'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'
import { formatearFecha, hoy as hoyISO } from './fechas'
import { desvincularPushAlSalir } from './push-client'
import {
  contarColaFinca,
  eliminarOperacionCola,
  encolarOperacion,
  guardarCacheFinca,
  leerCacheFinca,
  leerUltimaCacheFinca,
  limpiarCacheFinca,
  listarColaFinca,
  type OperacionCola,
  type PayloadsCola,
  type TipoOperacionCola,
} from './offline-db'
import { aplicarEvento, eventosIniciales, recalcularAnimal } from './rules'
import { createClient } from './supabase/client'
import type {
  Alerta,
  Animal,
  EstadoSolicitud,
  Evento,
  Fecha,
  MotivoBaja,
  PerfilUsuario,
  RegistroInicial,
  Rol,
  SolicitudCambio,
  TipoEvento,
  TipoSolicitudCambio,
} from './types'

interface DatosHato {
  animales: Animal[]
  eventos: Evento[]
  alertas: Alerta[]
  solicitudes: SolicitudCambio[]
}

const DATOS_VACIOS: DatosHato = {
  animales: [],
  eventos: [],
  alertas: [],
  solicitudes: [],
}

interface AnimalRow {
  id: string
  numero: string
  nombre: string
  raza: string
  edad: number
  estado: Animal['estado']
  ultimo_parto: string | null
  ultimo_servicio: string | null
  activa: boolean
  motivo_baja: MotivoBaja | null
  fecha_baja: string | null
}

interface EventoRow {
  id: string
  animal_id: string
  tipo: Evento['tipo']
  fecha: string
  detalle: string
}

interface AlertaRow {
  id: string
  animal_id: string
  tipo: Alerta['tipo']
  fecha: string
  estado: Alerta['estado']
}

interface SolicitudRow {
  id: string
  finca_id: string
  solicitado_por: string
  solicitante_nombre: string
  tipo: TipoSolicitudCambio
  animal_id: string | null
  resumen: string
  payload: Record<string, unknown>
  estado: EstadoSolicitud
  nota_propietario: string | null
  resuelto_por: string | null
  resuelto_en: string | null
  created_at: string
}

type ResultadoOperacion =
  | { ok: true; resumen: string; pendienteAprobacion?: boolean }
  | { ok: false; error: string }

type ResultadoSimple =
  | { ok: true; pendienteAprobacion?: boolean }
  | { ok: false; error: string }

interface HatoContext extends DatosHato {
  usuario: PerfilUsuario | null
  listo: boolean
  enLinea: boolean
  pendientes: number
  sincronizando: boolean
  sincronizarAhora: () => Promise<void>
  hoy: Fecha
  iniciarSesion: (
    email: string,
    password: string,
  ) => Promise<{ ok: true; rol: Rol } | { ok: false; error: string }>
  salir: () => Promise<void>
  agregarVaca: (v: {
    numero: string
    nombre: string
    raza: string
    edad: number
    registro: RegistroInicial
  }) => Promise<ResultadoOperacion>
  editarVaca: (
    id: string,
    v: { numero: string; nombre: string; raza: string; edad: number },
  ) => Promise<ResultadoSimple>
  darDeBajaVaca: (
    id: string,
    datosBaja: { motivo: MotivoBaja; fecha: Fecha },
  ) => Promise<ResultadoSimple>
  reactivarVaca: (id: string) => Promise<ResultadoSimple>
  registrarEvento: (e: {
    animalId: string
    tipo: TipoEvento
    fecha: Fecha
    detalle: string
  }) => Promise<ResultadoOperacion>
  editarEvento: (
    eventoId: string,
    cambios: { fecha: Fecha; detalle: string },
  ) => Promise<ResultadoSimple>
  eliminarEvento: (eventoId: string) => Promise<ResultadoSimple>
  marcarHecha: (alertaId: string) => Promise<ResultadoSimple>
  aprobarSolicitud: (solicitudId: string) => Promise<ResultadoSimple>
  rechazarSolicitud: (solicitudId: string, nota?: string) => Promise<ResultadoSimple>
  cancelarSolicitud: (solicitudId: string) => Promise<ResultadoSimple>
}

const Contexto = createContext<HatoContext | null>(null)

function mapAnimal(r: AnimalRow): Animal {
  return {
    id: r.id,
    numero: r.numero,
    nombre: r.nombre,
    raza: r.raza,
    edad: r.edad,
    estado: r.estado,
    ultimoParto: r.ultimo_parto ?? undefined,
    ultimoServicio: r.ultimo_servicio ?? undefined,
    activa: r.activa,
    motivoBaja: r.motivo_baja ?? undefined,
    fechaBaja: r.fecha_baja ?? undefined,
  }
}

function mapEvento(r: EventoRow): Evento {
  return {
    id: r.id,
    animalId: r.animal_id,
    tipo: r.tipo,
    fecha: r.fecha,
    detalle: r.detalle,
    sincronizado: true,
  }
}

function mapAlerta(r: AlertaRow): Alerta {
  return {
    id: r.id,
    animalId: r.animal_id,
    tipo: r.tipo,
    fecha: r.fecha,
    estado: r.estado,
  }
}

function mapSolicitud(r: SolicitudRow): SolicitudCambio {
  return {
    id: r.id,
    fincaId: r.finca_id,
    solicitadoPor: r.solicitado_por,
    solicitanteNombre: r.solicitante_nombre,
    tipo: r.tipo,
    animalId: r.animal_id ?? undefined,
    resumen: r.resumen,
    payload: r.payload,
    estado: r.estado,
    notaPropietario: r.nota_propietario ?? undefined,
    resueltoPor: r.resuelto_por ?? undefined,
    resueltoEn: r.resuelto_en ?? undefined,
    createdAt: r.created_at,
  }
}

function textoAvisos(nuevas: Alerta[], hoy: Fecha): string {
  return nuevas
    .map((a) =>
      a.fecha === hoy ? `${a.tipo}: hoy` : `${a.tipo}: ${formatearFecha(a.fecha)}`,
    )
    .join(' · ')
}

function traducirErrorAnimal(error: { code?: string; message: string }): string {
  if (error.code === '23505') {
    return 'Ya existe una vaca activa con ese número'
  }
  if (error.message.includes('FINCA_INACTIVA')) {
    return 'Tu finca está suspendida. Contacta al administrador.'
  }
  if (error.message.includes('LIMITE_ANIMALES_ALCANZADO')) {
    return 'Alcanzaste el límite de animales permitido por tu plan.'
  }
  return 'No se pudo guardar la vaca. Intente de nuevo.'
}

function esErrorDeRed(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : String(error ?? '')
  const lower = msg.toLowerCase()
  return (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('fetch failed')
  )
}

function esErrorPermanente(error: { code?: string; message?: string }): boolean {
  if (error.code === '23505') return true
  const msg = error.message ?? ''
  return (
    msg.includes('LIMITE_ANIMALES_ALCANZADO') ||
    msg.includes('FINCA_INACTIVA')
  )
}

function tieneConfigSupabase() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  )
}

function hace15DiasISO(): string {
  return new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString()
}

async function cargarPerfil(
  supabase: ReturnType<typeof createClient>,
  userId: string,
): Promise<PerfilUsuario | null> {
  const { data: perfil, error } = await supabase
    .from('perfiles')
    .select('id, nombre, rol, finca_id, activo')
    .eq('id', userId)
    .maybeSingle()

  if (error || !perfil || !perfil.activo) return null

  let fincaNombre: string | null = null
  let fincaActiva = true
  let fincaPlan: string | null = null
  let limiteAnimales: number | null = null

  if (perfil.finca_id) {
    const { data: finca } = await supabase
      .from('fincas')
      .select('nombre, activa, plan, limite_animales')
      .eq('id', perfil.finca_id)
      .maybeSingle()
    fincaNombre = finca?.nombre ?? null
    fincaActiva = finca?.activa ?? false
    fincaPlan = finca?.plan ?? null
    limiteAnimales = finca?.limite_animales ?? null
  }

  return {
    id: perfil.id,
    nombre: perfil.nombre,
    rol: perfil.rol as Rol,
    fincaId: perfil.finca_id,
    fincaNombre,
    fincaActiva,
    fincaPlan,
    limiteAnimales,
  }
}

async function sincronizarRecalculo(
  supabase: ReturnType<typeof createClient>,
  fincaId: string,
  animal: Animal,
  alertasNuevas: Alerta[],
): Promise<{ code?: string; message: string } | null> {
  const { error: errorAnimal } = await supabase
    .from('animales')
    .update({
      estado: animal.estado,
      ultimo_parto: animal.ultimoParto ?? null,
      ultimo_servicio: animal.ultimoServicio ?? null,
    })
    .eq('id', animal.id)
    .eq('finca_id', fincaId)

  if (errorAnimal) return errorAnimal

  const { error: errorBorrar } = await supabase
    .from('alertas')
    .delete()
    .eq('finca_id', fincaId)
    .eq('animal_id', animal.id)

  if (errorBorrar) return errorBorrar

  if (alertasNuevas.length > 0) {
    const { error: errorInsertar } = await supabase.from('alertas').insert(
      alertasNuevas.map((a) => ({
        id: a.id,
        finca_id: fincaId,
        animal_id: a.animalId,
        tipo: a.tipo,
        fecha: a.fecha,
        estado: a.estado,
      })),
    )
    if (errorInsertar) return errorInsertar
  }

  return null
}

async function ejecutarOperacionEnSupabase(
  supabase: ReturnType<typeof createClient>,
  op: OperacionCola,
): Promise<{ code?: string; message: string } | null> {
  const { fincaId } = op

  switch (op.tipo) {
    case 'CREAR_SOLICITUD': {
      const s = op.payload.solicitud
      const { error } = await supabase.from('solicitudes_cambio').insert({
        id: s.id,
        finca_id: s.fincaId,
        solicitado_por: s.solicitadoPor,
        solicitante_nombre: s.solicitanteNombre,
        tipo: s.tipo,
        animal_id: s.animalId ?? null,
        resumen: s.resumen,
        payload: s.payload,
        estado: 'pendiente',
        created_at: s.createdAt,
      })
      return error
    }
    case 'AGREGAR_VACA': {
      const { animal, eventos, alertas, creadoPor } = op.payload
      const { error: errorAnimal } = await supabase.from('animales').insert({
        id: animal.id,
        finca_id: fincaId,
        numero: animal.numero,
        nombre: animal.nombre,
        raza: animal.raza,
        edad: animal.edad,
        estado: animal.estado,
        ultimo_parto: animal.ultimoParto ?? null,
        ultimo_servicio: animal.ultimoServicio ?? null,
        activa: true,
      })
      if (errorAnimal) return errorAnimal

      if (eventos.length > 0) {
        const { error: errorEventos } = await supabase.from('eventos').insert(
          eventos.map((e) => ({
            id: e.id,
            finca_id: fincaId,
            animal_id: e.animalId,
            tipo: e.tipo,
            fecha: e.fecha,
            detalle: e.detalle,
            creado_por: creadoPor,
          })),
        )
        if (errorEventos) {
          await supabase.from('animales').delete().eq('id', animal.id)
          return errorEventos
        }
      }

      if (alertas.length > 0) {
        const { error: errorAlertas } = await supabase.from('alertas').insert(
          alertas.map((a) => ({
            id: a.id,
            finca_id: fincaId,
            animal_id: a.animalId,
            tipo: a.tipo,
            fecha: a.fecha,
            estado: a.estado,
          })),
        )
        if (errorAlertas) {
          await supabase.from('animales').delete().eq('id', animal.id)
          return errorAlertas
        }
      }
      return null
    }
    case 'EDITAR_VACA': {
      const { id, numero, nombre, raza, edad } = op.payload
      const { error } = await supabase
        .from('animales')
        .update({ numero, nombre, raza, edad })
        .eq('id', id)
        .eq('finca_id', fincaId)
      return error
    }
    case 'BAJA_VACA': {
      const { id, motivo, fecha } = op.payload
      const { error: errorAnimal } = await supabase
        .from('animales')
        .update({ activa: false, motivo_baja: motivo, fecha_baja: fecha })
        .eq('id', id)
        .eq('finca_id', fincaId)
      if (errorAnimal) return errorAnimal

      const { error: errorAlertas } = await supabase
        .from('alertas')
        .delete()
        .eq('finca_id', fincaId)
        .eq('animal_id', id)
        .eq('estado', 'Pendiente')
      return errorAlertas
    }
    case 'REACTIVAR_VACA': {
      const { id } = op.payload
      const { error } = await supabase
        .from('animales')
        .update({ activa: true, motivo_baja: null, fecha_baja: null })
        .eq('id', id)
        .eq('finca_id', fincaId)
      return error
    }
    case 'REGISTRAR_EVENTO': {
      const { evento, animalActualizado, nuevasAlertas, creadoPor } = op.payload
      const { error: errorEvento } = await supabase.from('eventos').insert({
        id: evento.id,
        finca_id: fincaId,
        animal_id: evento.animalId,
        tipo: evento.tipo,
        fecha: evento.fecha,
        detalle: evento.detalle,
        creado_por: creadoPor,
      })
      if (errorEvento) return errorEvento

      const { error: errorAnimal } = await supabase
        .from('animales')
        .update({
          estado: animalActualizado.estado,
          ultimo_parto: animalActualizado.ultimoParto ?? null,
          ultimo_servicio: animalActualizado.ultimoServicio ?? null,
        })
        .eq('id', evento.animalId)
        .eq('finca_id', fincaId)
      if (errorAnimal) return errorAnimal

      if (evento.tipo === 'Secado') {
        const { error: errorSecado } = await supabase
          .from('alertas')
          .update({ estado: 'Hecha' })
          .eq('finca_id', fincaId)
          .eq('animal_id', evento.animalId)
          .eq('tipo', 'Secado')
          .eq('estado', 'Pendiente')
        if (errorSecado) return errorSecado
      } else {
        const { error: errorBorrar } = await supabase
          .from('alertas')
          .delete()
          .eq('finca_id', fincaId)
          .eq('animal_id', evento.animalId)
          .eq('estado', 'Pendiente')
        if (errorBorrar) return errorBorrar
      }

      if (nuevasAlertas.length > 0) {
        const { error: errorInsertar } = await supabase.from('alertas').insert(
          nuevasAlertas.map((a) => ({
            id: a.id,
            finca_id: fincaId,
            animal_id: a.animalId,
            tipo: a.tipo,
            fecha: a.fecha,
            estado: a.estado,
          })),
        )
        if (errorInsertar) return errorInsertar
      }
      return null
    }
    case 'EDITAR_EVENTO': {
      const { eventoId, fecha, detalle, animalActualizado, alertasRecalculadas } =
        op.payload
      const { error: errorEvento } = await supabase
        .from('eventos')
        .update({ fecha, detalle })
        .eq('id', eventoId)
        .eq('finca_id', fincaId)
      if (errorEvento) return errorEvento

      return sincronizarRecalculo(
        supabase,
        fincaId,
        animalActualizado,
        alertasRecalculadas,
      )
    }
    case 'ELIMINAR_EVENTO': {
      const { eventoId, animalActualizado, alertasRecalculadas } = op.payload
      const { error: errorEliminar } = await supabase
        .from('eventos')
        .delete()
        .eq('id', eventoId)
        .eq('finca_id', fincaId)
      if (errorEliminar) return errorEliminar

      return sincronizarRecalculo(
        supabase,
        fincaId,
        animalActualizado,
        alertasRecalculadas,
      )
    }
    case 'MARCAR_HECHA': {
      const { error } = await supabase
        .from('alertas')
        .update({ estado: 'Hecha' })
        .eq('id', op.payload.alertaId)
        .eq('finca_id', fincaId)
      return error
    }
  }
}

export function HatoProvider({ children }: { children: ReactNode }) {
  const [datos, setDatos] = useState<DatosHato>(DATOS_VACIOS)
  const [usuario, setUsuario] = useState<PerfilUsuario | null>(null)
  const [authLista, setAuthLista] = useState(false)
  const [hatoCargado, setHatoCargado] = useState(false)
  const [enLinea, setEnLinea] = useState(true)
  const [pendientes, setPendientes] = useState(0)
  const [sincronizando, setSincronizando] = useState(false)
  const [hoy, setHoy] = useState<Fecha>(() => hoyISO())

  const iniciandoRef = useRef(false)
  const sincronizandoRef = useRef(false)
  const precacheadoRef = useRef<string | null>(null)
  const ultimoEncoladoRef = useRef(0)
  const datosRef = useRef<DatosHato>(DATOS_VACIOS)
  const usuarioRef = useRef<PerfilUsuario | null>(null)

  useEffect(() => {
    datosRef.current = datos
  }, [datos])

  useEffect(() => {
    usuarioRef.current = usuario
  }, [usuario])

  const persistirSnapshot = useCallback(
    async (perfil: PerfilUsuario, siguiente: DatosHato) => {
      if (!perfil.fincaId) return
      await guardarCacheFinca({
        fincaId: perfil.fincaId,
        perfil,
        animales: siguiente.animales,
        eventos: siguiente.eventos,
        alertas: siguiente.alertas,
        solicitudes: siguiente.solicitudes,
        actualizadoEn: new Date().toISOString(),
      })
    },
    [],
  )

  const aplicarYCachear = useCallback(
    (perfil: PerfilUsuario, siguiente: DatosHato) => {
      datosRef.current = siguiente
      setDatos(siguiente)
      void persistirSnapshot(perfil, siguiente)
    },
    [persistirSnapshot],
  )

  const guardarEnCola = useCallback(
    async <K extends TipoOperacionCola>(
      fincaId: string,
      tipo: K,
      payload: PayloadsCola[K],
    ) => {
      const marca = Math.max(Date.now(), ultimoEncoladoRef.current + 1)
      ultimoEncoladoRef.current = marca
      const op = {
        id: crypto.randomUUID(),
        fincaId,
        tipo,
        payload,
        creadoEn: new Date(marca).toISOString(),
      } as OperacionCola
      await encolarOperacion(op)
      const total = await contarColaFinca(fincaId)
      setPendientes(total)
    },
    [],
  )

  const refrescarDesdeSupabase = useCallback(
    async (perfil: PerfilUsuario) => {
      const fincaId = perfil.fincaId
      if (!fincaId || !perfil.fincaActiva || !tieneConfigSupabase()) return false
      const supabase = createClient()
      try {
        const limiteFecha = hace15DiasISO()
        const [resAnimales, resEventos, resAlertas, resSolicitudes] =
          await Promise.all([
            supabase
              .from('animales')
              .select(
                'id, numero, nombre, raza, edad, estado, ultimo_parto, ultimo_servicio, activa, motivo_baja, fecha_baja',
              )
              .eq('finca_id', fincaId),
            supabase
              .from('eventos')
              .select('id, animal_id, tipo, fecha, detalle')
              .eq('finca_id', fincaId),
            supabase
              .from('alertas')
              .select('id, animal_id, tipo, fecha, estado')
              .eq('finca_id', fincaId),
            supabase
              .from('solicitudes_cambio')
              .select(
                'id, finca_id, solicitado_por, solicitante_nombre, tipo, animal_id, resumen, payload, estado, nota_propietario, resuelto_por, resuelto_en, created_at',
              )
              .eq('finca_id', fincaId)
              .or(`estado.eq.pendiente,created_at.gte.${limiteFecha}`)
              .order('created_at', { ascending: false }),
          ])

        if (
          resAnimales.error ||
          resEventos.error ||
          resAlertas.error ||
          resSolicitudes.error
        ) {
          return false
        }

        const siguiente: DatosHato = {
          animales: (resAnimales.data as AnimalRow[]).map(mapAnimal),
          eventos: (resEventos.data as EventoRow[]).map(mapEvento),
          alertas: (resAlertas.data as AlertaRow[]).map(mapAlerta),
          solicitudes: (resSolicitudes.data as SolicitudRow[]).map(mapSolicitud),
        }
        aplicarYCachear(perfil, siguiente)
        return true
      } catch {
        return false
      }
    },
    [aplicarYCachear],
  )

  const sincronizarPendientes = useCallback(
    async (perfilObjetivo?: PerfilUsuario, mostrarToast = true) => {
      const perfil = perfilObjetivo ?? usuarioRef.current
      const fincaId = perfil?.fincaId
      if (!perfil || !fincaId || !tieneConfigSupabase()) return
      if (typeof navigator !== 'undefined' && !navigator.onLine) return
      if (sincronizandoRef.current) return

      sincronizandoRef.current = true
      setSincronizando(true)

      try {
        const cola = await listarColaFinca(fincaId)
        if (cola.length === 0) {
          setPendientes(0)
          return
        }

        const supabase = createClient()
        let aplicadas = 0
        let descartadas = 0

        for (const op of cola) {
          let errorOp: { code?: string; message: string } | null = null
          try {
            errorOp = await ejecutarOperacionEnSupabase(supabase, op)
          } catch (err) {
            errorOp = {
              message: err instanceof Error ? err.message : 'Failed to fetch',
            }
          }

          if (!errorOp) {
            await eliminarOperacionCola(op.id)
            aplicadas += 1
            if (op.tipo === 'CREAR_SOLICITUD') {
              void fetch('/api/push/solicitud', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ resumen: op.payload.solicitud.resumen }),
              }).catch(() => {})
            }
            continue
          }

          if (esErrorDeRed(errorOp)) {
            break
          }

          if (esErrorPermanente(errorOp)) {
            await eliminarOperacionCola(op.id)
            descartadas += 1
            toast.error(traducirErrorAnimal(errorOp))
            continue
          }

          break
        }

        const restantes = await contarColaFinca(fincaId)
        setPendientes(restantes)

        if (aplicadas > 0 || descartadas > 0) {
          await refrescarDesdeSupabase(perfil)
        }

        if (mostrarToast && restantes === 0 && aplicadas > 0) {
          toast.success(
            aplicadas === 1
              ? '1 cambio pendiente sincronizado'
              : `${aplicadas} cambios pendientes sincronizados`,
          )
        }
      } finally {
        sincronizandoRef.current = false
        setSincronizando(false)
      }
    },
    [refrescarDesdeSupabase],
  )

  const sincronizarAhora = useCallback(async () => {
    await sincronizarPendientes(undefined, true)
  }, [sincronizarPendientes])

  const crearSolicitudMayordomo = useCallback(
    async (entrada: {
      tipo: TipoSolicitudCambio
      animalId?: string
      resumen: string
      payload: Record<string, unknown>
    }): Promise<ResultadoOperacion> => {
      const perfil = usuarioRef.current
      const fincaId = perfil?.fincaId
      if (!perfil || !fincaId) {
        return { ok: false, error: 'Tu usuario no tiene una finca asignada.' }
      }
      if (!perfil.fincaActiva) {
        return {
          ok: false,
          error: 'Tu finca está suspendida. Contacta al administrador.',
        }
      }

      const solicitud: SolicitudCambio = {
        id: crypto.randomUUID(),
        fincaId,
        solicitadoPor: perfil.id,
        solicitanteNombre: perfil.nombre,
        tipo: entrada.tipo,
        animalId: entrada.animalId,
        resumen: entrada.resumen,
        payload: entrada.payload,
        estado: 'pendiente',
        createdAt: new Date().toISOString(),
      }

      const actuales = datosRef.current
      const siguiente: DatosHato = {
        ...actuales,
        solicitudes: [solicitud, ...actuales.solicitudes],
      }

      if (!navigator.onLine) {
        aplicarYCachear(perfil, siguiente)
        await guardarEnCola(fincaId, 'CREAR_SOLICITUD', { solicitud })
        return { ok: true, resumen: '', pendienteAprobacion: true }
      }

      try {
        const supabase = createClient()
        const error = await ejecutarOperacionEnSupabase(supabase, {
          id: 'online',
          fincaId,
          tipo: 'CREAR_SOLICITUD',
          payload: { solicitud },
          creadoEn: solicitud.createdAt,
        })
        if (error) {
          if (esErrorDeRed(error)) {
            aplicarYCachear(perfil, siguiente)
            await guardarEnCola(fincaId, 'CREAR_SOLICITUD', { solicitud })
            return { ok: true, resumen: '', pendienteAprobacion: true }
          }
          return { ok: false, error: 'No se pudo enviar la solicitud.' }
        }
      } catch (err) {
        if (esErrorDeRed(err)) {
          aplicarYCachear(perfil, siguiente)
          await guardarEnCola(fincaId, 'CREAR_SOLICITUD', { solicitud })
          return { ok: true, resumen: '', pendienteAprobacion: true }
        }
        return { ok: false, error: 'No se pudo enviar la solicitud.' }
      }

      aplicarYCachear(perfil, siguiente)
      void fetch('/api/push/solicitud', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resumen: solicitud.resumen }),
      }).catch(() => {})
      return { ok: true, resumen: '', pendienteAprobacion: true }
    },
    [aplicarYCachear, guardarEnCola],
  )

  useEffect(() => {
    setHoy(hoyISO())
    setEnLinea(navigator.onLine)
    const subir = () => {
      setEnLinea(true)
      void sincronizarPendientes(undefined, true)
    }
    const bajar = () => setEnLinea(false)
    window.addEventListener('online', subir)
    window.addEventListener('offline', bajar)
    return () => {
      window.removeEventListener('online', subir)
      window.removeEventListener('offline', bajar)
    }
  }, [sincronizarPendientes])

  useEffect(() => {
    if (!tieneConfigSupabase()) {
      setAuthLista(true)
      return
    }

    const supabase = createClient()
    let cancelado = false

    async function restaurarDesdeCacheLocal(): Promise<boolean> {
      const cache = await leerUltimaCacheFinca()
      if (cancelado || !cache) return false
      const restaurados: DatosHato = {
        animales: cache.animales,
        eventos: cache.eventos,
        alertas: cache.alertas,
        solicitudes: cache.solicitudes ?? [],
      }
      setUsuario(cache.perfil)
      setDatos(restaurados)
      datosRef.current = restaurados
      setPendientes(await contarColaFinca(cache.fincaId))
      setHatoCargado(true)
      return true
    }

    async function hidratarSesion() {
      const restaurada = await restaurarDesdeCacheLocal()
      if (cancelado) return

      if (!navigator.onLine) {
        if (!restaurada) {
          const {
            data: { session },
          } = await supabase.auth.getSession()
          if (cancelado) return
          if (!session) setUsuario(null)
        }
        setAuthLista(true)
        return
      }

      try {
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser()
        if (cancelado) return

        if (error && esErrorDeRed(error)) {
          if (!restaurada) {
            await supabase.auth.getSession()
          }
          setAuthLista(true)
          return
        }

        if (!user) {
          if (!restaurada) {
            setUsuario(null)
          } else {
            const {
              data: { session },
            } = await supabase.auth.getSession()
            if (cancelado) return
            if (!session) {
              await limpiarCacheFinca()
              setUsuario(null)
              setDatos(DATOS_VACIOS)
              setPendientes(0)
            }
          }
          setAuthLista(true)
          return
        }

        const perfil = await cargarPerfil(supabase, user.id)
        if (cancelado) return
        if (!perfil) {
          if (!restaurada) {
            await supabase.auth.signOut()
            setUsuario(null)
          }
        } else {
          setUsuario(perfil)
        }
        setAuthLista(true)
      } catch {
        if (!restaurada) {
          await restaurarDesdeCacheLocal()
        }
        if (!cancelado) setAuthLista(true)
      }
    }

    void hidratarSesion()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION' || iniciandoRef.current) return
      if (event === 'SIGNED_OUT') {
        setUsuario(null)
        setDatos(DATOS_VACIOS)
        setPendientes(0)
        setHatoCargado(false)
        setAuthLista(true)
        return
      }
      if (!session?.user || !navigator.onLine) return
      if (
        event === 'SIGNED_IN' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED'
      ) {
        void cargarPerfil(supabase, session.user.id).then((perfil) => {
          if (cancelado || !perfil) return
          setUsuario(perfil)
          setAuthLista(true)
        })
      }
    })

    return () => {
      cancelado = true
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!authLista) return
    const perfil = usuario
    const fincaId = perfil?.fincaId
    if (!perfil || !fincaId || !perfil.fincaActiva || !tieneConfigSupabase()) {
      setDatos(DATOS_VACIOS)
      setPendientes(0)
      setHatoCargado(true)
      return
    }

    let cancelado = false

    async function cargarHatoCacheFirst() {
      const [cache, totalCola] = await Promise.all([
        leerCacheFinca(fincaId!),
        contarColaFinca(fincaId!),
      ])
      if (cancelado) return

      setPendientes(totalCola)

      if (cache) {
        const restaurados: DatosHato = {
          animales: cache.animales,
          eventos: cache.eventos,
          alertas: cache.alertas,
          solicitudes: cache.solicitudes ?? [],
        }
        setDatos(restaurados)
        datosRef.current = restaurados
        setHatoCargado(true)
      }

      if (!navigator.onLine) {
        setHatoCargado(true)
        return
      }

      if (totalCola > 0) {
        await sincronizarPendientes(perfil!, false)
      } else {
        await refrescarDesdeSupabase(perfil!)
      }

      if (!cancelado) {
        setHatoCargado(true)
      }
    }

    void cargarHatoCacheFirst()

    return () => {
      cancelado = true
    }
  }, [authLista, usuario?.fincaId, usuario?.fincaActiva, refrescarDesdeSupabase, sincronizarPendientes])

  useEffect(() => {
    if (!authLista || !usuario) return
    if (usuario.rol !== 'propietario' && usuario.rol !== 'mayordomo') return
    if (!usuario.fincaId || !usuario.fincaActiva) return
    if (!navigator.onLine || !('serviceWorker' in navigator)) return

    const clave = `${usuario.id}:${usuario.fincaId}`
    if (precacheadoRef.current === clave) return
    precacheadoRef.current = clave

    void navigator.serviceWorker.ready
      .then((reg) => {
        reg.active?.postMessage({
          type: 'PRECACHE_ROUTES',
          routes: ['/hoy', '/hato', '/reporte', '/vaca'],
        })
      })
      .catch(() => {
        precacheadoRef.current = null
      })
  }, [authLista, usuario])

  const iniciarSesion = useCallback<HatoContext['iniciarSesion']>(
    async (email, password) => {
      if (!tieneConfigSupabase()) {
        return {
          ok: false,
          error: 'Falta configurar las variables de entorno de Supabase.',
        }
      }
      if (!navigator.onLine) {
        return {
          ok: false,
          error: 'Necesitas conexión a internet para iniciar sesión.',
        }
      }

      const supabase = createClient()
      iniciandoRef.current = true
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error || !data.user) {
          return { ok: false, error: 'Correo o contraseña incorrectos.' }
        }
        const perfil = await cargarPerfil(supabase, data.user.id)
        if (!perfil) {
          await supabase.auth.signOut()
          setUsuario(null)
          return {
            ok: false,
            error: 'Tu cuenta no tiene un perfil asignado en HatoAlerta.',
          }
        }
        setUsuario(perfil)
        setAuthLista(true)
        return { ok: true, rol: perfil.rol }
      } finally {
        iniciandoRef.current = false
      }
    },
    [],
  )

  const salir = useCallback(async () => {
    const fincaId = usuarioRef.current?.fincaId ?? undefined
    precacheadoRef.current = null
    await desvincularPushAlSalir()
    await limpiarCacheFinca(fincaId)
    if (tieneConfigSupabase() && navigator.onLine) {
      try {
        const supabase = createClient()
        await supabase.auth.signOut()
      } catch {
        // Cierre local garantizado aunque falle la red
      }
    }
    setUsuario(null)
    setDatos(DATOS_VACIOS)
    datosRef.current = DATOS_VACIOS
    setPendientes(0)
    setHatoCargado(false)
  }, [])

  const agregarVaca = useCallback<HatoContext['agregarVaca']>(
    async ({ numero, nombre, raza, edad, registro }) => {
      const perfil = usuarioRef.current
      const fincaId = perfil?.fincaId
      if (!fincaId || !perfil) {
        return { ok: false, error: 'Tu usuario no tiene una finca asignada.' }
      }
      if (!perfil.fincaActiva) {
        return {
          ok: false,
          error: 'Tu finca está suspendida. Contacta al administrador.',
        }
      }
      const actuales = datosRef.current
      const activas = actuales.animales.filter((a) => a.activa)
      if (
        perfil.limiteAnimales !== null &&
        activas.length >= perfil.limiteAnimales
      ) {
        return {
          ok: false,
          error: `Alcanzaste el límite de ${perfil.limiteAnimales} animales de tu plan.`,
        }
      }
      const limpio = numero.trim()
      if (activas.some((a) => a.numero === limpio)) {
        return { ok: false, error: 'Ya existe una vaca activa con ese número' }
      }

      if (perfil.rol === 'mayordomo') {
        return crearSolicitudMayordomo({
          tipo: 'AGREGAR_VACA',
          resumen: `Agregar vaca #${limpio} · ${nombre.trim()}`,
          payload: {
            numero: limpio,
            nombre: nombre.trim(),
            raza: raza.trim(),
            edad,
            registro,
          },
        })
      }

      const construir = (sincronizado: boolean) => {
        let animal: Animal = {
          id: crypto.randomUUID(),
          numero: limpio,
          nombre: nombre.trim(),
          raza: raza.trim(),
          edad,
          estado: 'Vacía',
          activa: true,
        }
        let alertasAnimal: Alerta[] = []
        const nuevosEventos: Evento[] = []

        for (const inicial of eventosIniciales(registro)) {
          const evento: Evento = {
            id: crypto.randomUUID(),
            animalId: animal.id,
            tipo: inicial.tipo,
            fecha: inicial.fecha,
            detalle: inicial.detalle,
            sincronizado,
          }
          const r = aplicarEvento(animal, evento, alertasAnimal)
          animal = r.animal
          alertasAnimal = r.alertas
          nuevosEventos.push(evento)
        }
        return { animal, nuevosEventos, alertasAnimal }
      }

      if (!navigator.onLine) {
        const { animal, nuevosEventos, alertasAnimal } = construir(false)
        const siguiente: DatosHato = {
          ...actuales,
          animales: [...actuales.animales, animal],
          eventos: [...actuales.eventos, ...nuevosEventos],
          alertas: [...actuales.alertas, ...alertasAnimal],
        }
        aplicarYCachear(perfil, siguiente)
        await guardarEnCola(fincaId, 'AGREGAR_VACA', {
          animal,
          eventos: nuevosEventos,
          alertas: alertasAnimal,
          creadoPor: perfil.id,
        })
        toast.info('Guardado en el dispositivo. Se enviará al volver la conexión.')
        return { ok: true, resumen: textoAvisos(alertasAnimal, hoy) }
      }

      const { animal, nuevosEventos, alertasAnimal } = construir(true)
      const supabase = createClient()
      try {
        const op: OperacionCola = {
          id: 'online',
          fincaId,
          tipo: 'AGREGAR_VACA',
          payload: {
            animal,
            eventos: nuevosEventos,
            alertas: alertasAnimal,
            creadoPor: perfil.id,
          },
          creadoEn: new Date().toISOString(),
        }
        const errorOp = await ejecutarOperacionEnSupabase(supabase, op)
        if (errorOp) {
          if (esErrorDeRed(errorOp)) {
            const eventosPendientes = nuevosEventos.map((e) => ({
              ...e,
              sincronizado: false,
            }))
            aplicarYCachear(perfil, {
              ...actuales,
              animales: [...actuales.animales, animal],
              eventos: [...actuales.eventos, ...eventosPendientes],
              alertas: [...actuales.alertas, ...alertasAnimal],
            })
            await guardarEnCola(fincaId, 'AGREGAR_VACA', {
              animal,
              eventos: eventosPendientes,
              alertas: alertasAnimal,
              creadoPor: perfil.id,
            })
            toast.info('Guardado en el dispositivo. Se enviará al volver la conexión.')
            return { ok: true, resumen: textoAvisos(alertasAnimal, hoy) }
          }
          return { ok: false, error: traducirErrorAnimal(errorOp) }
        }
      } catch (err) {
        if (esErrorDeRed(err)) {
          const eventosPendientes = nuevosEventos.map((e) => ({
            ...e,
            sincronizado: false,
          }))
          aplicarYCachear(perfil, {
            ...actuales,
            animales: [...actuales.animales, animal],
            eventos: [...actuales.eventos, ...eventosPendientes],
            alertas: [...actuales.alertas, ...alertasAnimal],
          })
          await guardarEnCola(fincaId, 'AGREGAR_VACA', {
            animal,
            eventos: eventosPendientes,
            alertas: alertasAnimal,
            creadoPor: perfil.id,
          })
          toast.info('Guardado en el dispositivo. Se enviará al volver la conexión.')
          return { ok: true, resumen: textoAvisos(alertasAnimal, hoy) }
        }
        return { ok: false, error: 'No se pudo guardar la vaca. Intente de nuevo.' }
      }

      aplicarYCachear(perfil, {
        ...actuales,
        animales: [...actuales.animales, animal],
        eventos: [...actuales.eventos, ...nuevosEventos],
        alertas: [...actuales.alertas, ...alertasAnimal],
      })
      return { ok: true, resumen: textoAvisos(alertasAnimal, hoy) }
    },
    [hoy, aplicarYCachear, guardarEnCola, crearSolicitudMayordomo],
  )

  const editarVaca = useCallback<HatoContext['editarVaca']>(
    async (id, { numero, nombre, raza, edad }) => {
      const perfil = usuarioRef.current
      const fincaId = perfil?.fincaId
      if (!fincaId || !perfil) {
        return { ok: false, error: 'Tu usuario no tiene una finca asignada.' }
      }
      if (!perfil.fincaActiva) {
        return {
          ok: false,
          error: 'Tu finca está suspendida. Contacta al administrador.',
        }
      }
      const limpio = numero.trim()
      const nombreLimpio = nombre.trim()
      const razaLimpia = raza.trim()
      const actuales = datosRef.current

      if (perfil.rol === 'mayordomo') {
        const actual = actuales.animales.find((a) => a.id === id)
        const etiqueta = actual ? `#${actual.numero}` : `#${limpio}`
        return crearSolicitudMayordomo({
          tipo: 'EDITAR_VACA',
          animalId: id,
          resumen: `Editar vaca ${etiqueta} · ${nombreLimpio}`,
          payload: { id, numero: limpio, nombre: nombreLimpio, raza: razaLimpia, edad },
        })
      }

      const siguiente: DatosHato = {
        ...actuales,
        animales: actuales.animales.map((a) =>
          a.id === id
            ? { ...a, numero: limpio, nombre: nombreLimpio, raza: razaLimpia, edad }
            : a,
        ),
      }
      const payload = { id, numero: limpio, nombre: nombreLimpio, raza: razaLimpia, edad }

      if (!navigator.onLine) {
        aplicarYCachear(perfil, siguiente)
        await guardarEnCola(fincaId, 'EDITAR_VACA', payload)
        toast.info('Cambios guardados en el dispositivo.')
        return { ok: true }
      }

      try {
        const supabase = createClient()
        const { error } = await supabase
          .from('animales')
          .update({ numero: limpio, nombre: nombreLimpio, raza: razaLimpia, edad })
          .eq('id', id)
          .eq('finca_id', fincaId)

        if (error) {
          if (esErrorDeRed(error)) {
            aplicarYCachear(perfil, siguiente)
            await guardarEnCola(fincaId, 'EDITAR_VACA', payload)
            toast.info('Cambios guardados en el dispositivo.')
            return { ok: true }
          }
          return { ok: false, error: traducirErrorAnimal(error) }
        }
      } catch (err) {
        if (esErrorDeRed(err)) {
          aplicarYCachear(perfil, siguiente)
          await guardarEnCola(fincaId, 'EDITAR_VACA', payload)
          toast.info('Cambios guardados en el dispositivo.')
          return { ok: true }
        }
        return { ok: false, error: 'No se pudo actualizar la vaca.' }
      }

      aplicarYCachear(perfil, siguiente)
      return { ok: true }
    },
    [aplicarYCachear, guardarEnCola, crearSolicitudMayordomo],
  )

  const darDeBajaVaca = useCallback<HatoContext['darDeBajaVaca']>(
    async (id, { motivo, fecha }) => {
      const perfil = usuarioRef.current
      const fincaId = perfil?.fincaId
      if (!fincaId || !perfil || perfil.rol !== 'propietario') {
        return { ok: false, error: 'Solo el propietario puede dar de baja vacas.' }
      }
      const actuales = datosRef.current
      const siguiente: DatosHato = {
        ...actuales,
        animales: actuales.animales.map((a) =>
          a.id === id
            ? { ...a, activa: false, motivoBaja: motivo, fechaBaja: fecha }
            : a,
        ),
        alertas: actuales.alertas.filter(
          (a) => !(a.animalId === id && a.estado === 'Pendiente'),
        ),
      }
      const payload = { id, motivo, fecha }

      if (!navigator.onLine) {
        aplicarYCachear(perfil, siguiente)
        await guardarEnCola(fincaId, 'BAJA_VACA', payload)
        toast.info('Baja guardada en el dispositivo.')
        return { ok: true }
      }

      try {
        const supabase = createClient()
        const error = await ejecutarOperacionEnSupabase(supabase, {
          id: 'online',
          fincaId,
          tipo: 'BAJA_VACA',
          payload,
          creadoEn: new Date().toISOString(),
        })
        if (error) {
          if (esErrorDeRed(error)) {
            aplicarYCachear(perfil, siguiente)
            await guardarEnCola(fincaId, 'BAJA_VACA', payload)
            toast.info('Baja guardada en el dispositivo.')
            return { ok: true }
          }
          return { ok: false, error: 'No se pudo dar de baja la vaca.' }
        }
      } catch (err) {
        if (esErrorDeRed(err)) {
          aplicarYCachear(perfil, siguiente)
          await guardarEnCola(fincaId, 'BAJA_VACA', payload)
          toast.info('Baja guardada en el dispositivo.')
          return { ok: true }
        }
        return { ok: false, error: 'No se pudo dar de baja la vaca.' }
      }

      aplicarYCachear(perfil, siguiente)
      return { ok: true }
    },
    [aplicarYCachear, guardarEnCola],
  )

  const reactivarVaca = useCallback<HatoContext['reactivarVaca']>(
    async (id) => {
      const perfil = usuarioRef.current
      const fincaId = perfil?.fincaId
      if (!fincaId || !perfil || perfil.rol !== 'propietario') {
        return { ok: false, error: 'Solo el propietario puede reactivar vacas.' }
      }
      const actuales = datosRef.current
      const siguiente: DatosHato = {
        ...actuales,
        animales: actuales.animales.map((a) =>
          a.id === id
            ? { ...a, activa: true, motivoBaja: undefined, fechaBaja: undefined }
            : a,
        ),
      }
      const payload = { id }

      if (!navigator.onLine) {
        aplicarYCachear(perfil, siguiente)
        await guardarEnCola(fincaId, 'REACTIVAR_VACA', payload)
        toast.info('Reactivación guardada en el dispositivo.')
        return { ok: true }
      }

      try {
        const supabase = createClient()
        const { error } = await supabase
          .from('animales')
          .update({ activa: true, motivo_baja: null, fecha_baja: null })
          .eq('id', id)
          .eq('finca_id', fincaId)
        if (error) {
          if (esErrorDeRed(error)) {
            aplicarYCachear(perfil, siguiente)
            await guardarEnCola(fincaId, 'REACTIVAR_VACA', payload)
            toast.info('Reactivación guardada en el dispositivo.')
            return { ok: true }
          }
          return { ok: false, error: traducirErrorAnimal(error) }
        }
      } catch (err) {
        if (esErrorDeRed(err)) {
          aplicarYCachear(perfil, siguiente)
          await guardarEnCola(fincaId, 'REACTIVAR_VACA', payload)
          toast.info('Reactivación guardada en el dispositivo.')
          return { ok: true }
        }
        return { ok: false, error: 'No se pudo reactivar la vaca.' }
      }

      aplicarYCachear(perfil, siguiente)
      return { ok: true }
    },
    [aplicarYCachear, guardarEnCola],
  )

  const registrarEvento = useCallback<HatoContext['registrarEvento']>(
    async ({ animalId, tipo, fecha, detalle }) => {
      const perfil = usuarioRef.current
      const fincaId = perfil?.fincaId
      if (!fincaId || !perfil) {
        return { ok: false, error: 'Tu usuario no tiene una finca asignada.' }
      }
      const actuales = datosRef.current
      const animal = actuales.animales.find((a) => a.id === animalId)
      if (!animal) {
        return { ok: false, error: 'No se encontró esta vaca.' }
      }
      if (!animal.activa) {
        return {
          ok: false,
          error: 'No se pueden registrar eventos en una vaca dada de baja.',
        }
      }

      if (perfil.rol === 'mayordomo') {
        return crearSolicitudMayordomo({
          tipo: 'REGISTRAR_EVENTO',
          animalId,
          resumen: `Registrar ${tipo} en vaca #${animal.numero} · ${animal.nombre}`,
          payload: { animalId, tipo, fecha, detalle },
        })
      }

      const eventoBase: Evento = {
        id: crypto.randomUUID(),
        animalId,
        tipo,
        fecha,
        detalle,
        sincronizado: navigator.onLine,
      }
      const r = aplicarEvento(animal, eventoBase, actuales.alertas)
      const siguienteLocal: DatosHato = {
        ...actuales,
        animales: actuales.animales.map((a) => (a.id === animalId ? r.animal : a)),
        eventos: [...actuales.eventos, eventoBase],
        alertas: r.alertas,
      }

      const payloadOffline = {
        evento: { ...eventoBase, sincronizado: false },
        animalActualizado: r.animal,
        nuevasAlertas: r.nuevas,
        creadoPor: perfil.id,
      }

      if (!navigator.onLine) {
        aplicarYCachear(perfil, {
          ...siguienteLocal,
          eventos: [...actuales.eventos, { ...eventoBase, sincronizado: false }],
        })
        await guardarEnCola(fincaId, 'REGISTRAR_EVENTO', payloadOffline)
        toast.info('Evento guardado en el dispositivo.')
        return { ok: true, resumen: textoAvisos(r.nuevas, hoy) }
      }

      try {
        const supabase = createClient()
        const error = await ejecutarOperacionEnSupabase(supabase, {
          id: 'online',
          fincaId,
          tipo: 'REGISTRAR_EVENTO',
          payload: {
            evento: { ...eventoBase, sincronizado: true },
            animalActualizado: r.animal,
            nuevasAlertas: r.nuevas,
            creadoPor: perfil.id,
          },
          creadoEn: new Date().toISOString(),
        })
        if (error) {
          if (esErrorDeRed(error)) {
            aplicarYCachear(perfil, {
              ...siguienteLocal,
              eventos: [...actuales.eventos, { ...eventoBase, sincronizado: false }],
            })
            await guardarEnCola(fincaId, 'REGISTRAR_EVENTO', payloadOffline)
            toast.info('Evento guardado en el dispositivo.')
            return { ok: true, resumen: textoAvisos(r.nuevas, hoy) }
          }
          return { ok: false, error: 'No se pudo registrar el evento. Intente de nuevo.' }
        }
      } catch (err) {
        if (esErrorDeRed(err)) {
          aplicarYCachear(perfil, {
            ...siguienteLocal,
            eventos: [...actuales.eventos, { ...eventoBase, sincronizado: false }],
          })
          await guardarEnCola(fincaId, 'REGISTRAR_EVENTO', payloadOffline)
          toast.info('Evento guardado en el dispositivo.')
          return { ok: true, resumen: textoAvisos(r.nuevas, hoy) }
        }
        return { ok: false, error: 'No se pudo registrar el evento. Intente de nuevo.' }
      }

      aplicarYCachear(perfil, {
        ...siguienteLocal,
        eventos: [...actuales.eventos, { ...eventoBase, sincronizado: true }],
      })
      return { ok: true, resumen: textoAvisos(r.nuevas, hoy) }
    },
    [hoy, aplicarYCachear, guardarEnCola, crearSolicitudMayordomo],
  )

  const editarEvento = useCallback<HatoContext['editarEvento']>(
    async (eventoId, { fecha, detalle }) => {
      const perfil = usuarioRef.current
      const fincaId = perfil?.fincaId
      if (!fincaId || !perfil) {
        return { ok: false, error: 'Tu usuario no tiene una finca asignada.' }
      }
      const actuales = datosRef.current
      const eventoActual = actuales.eventos.find((e) => e.id === eventoId)
      if (!eventoActual) {
        return { ok: false, error: 'No se encontró el evento.' }
      }
      const animal = actuales.animales.find((a) => a.id === eventoActual.animalId)
      if (!animal) {
        return { ok: false, error: 'No se encontró la vaca asociada.' }
      }

      const detalleLimpio = detalle.trim()

      if (perfil.rol === 'mayordomo') {
        return crearSolicitudMayordomo({
          tipo: 'EDITAR_EVENTO',
          animalId: animal.id,
          resumen: `Corregir ${eventoActual.tipo} en vaca #${animal.numero} · ${animal.nombre}`,
          payload: { eventoId, fecha, detalle: detalleLimpio },
        })
      }

      const eventosActualizados = actuales.eventos.map((e) =>
        e.id === eventoId
          ? { ...e, fecha, detalle: detalleLimpio, sincronizado: navigator.onLine }
          : e,
      )
      const eventosAnimal = eventosActualizados.filter((e) => e.animalId === animal.id)
      const alertasPrevias = actuales.alertas.filter((a) => a.animalId === animal.id)
      const recalculo = recalcularAnimal(animal, eventosAnimal, alertasPrevias)

      const payload = {
        eventoId,
        fecha,
        detalle: detalleLimpio,
        animalActualizado: recalculo.animal,
        alertasRecalculadas: recalculo.alertas,
      }
      const siguienteLocal: DatosHato = {
        ...actuales,
        animales: actuales.animales.map((a) =>
          a.id === animal.id ? recalculo.animal : a,
        ),
        eventos: eventosActualizados,
        alertas: [
          ...actuales.alertas.filter((a) => a.animalId !== animal.id),
          ...recalculo.alertas,
        ],
      }

      const guardarOffline = async () => {
        aplicarYCachear(perfil, {
          ...siguienteLocal,
          eventos: siguienteLocal.eventos.map((e) =>
            e.id === eventoId ? { ...e, sincronizado: false } : e,
          ),
        })
        await guardarEnCola(fincaId, 'EDITAR_EVENTO', payload)
        toast.info('Cambio guardado en el dispositivo.')
        return { ok: true as const }
      }

      if (!navigator.onLine) return guardarOffline()

      try {
        const supabase = createClient()
        const error = await ejecutarOperacionEnSupabase(supabase, {
          id: 'online',
          fincaId,
          tipo: 'EDITAR_EVENTO',
          payload,
          creadoEn: new Date().toISOString(),
        })
        if (error) {
          if (esErrorDeRed(error)) return guardarOffline()
          return { ok: false, error: 'No se pudo actualizar el evento.' }
        }
      } catch (err) {
        if (esErrorDeRed(err)) return guardarOffline()
        return { ok: false, error: 'No se pudo actualizar el evento.' }
      }

      aplicarYCachear(perfil, {
        ...siguienteLocal,
        eventos: siguienteLocal.eventos.map((e) =>
          e.id === eventoId ? { ...e, sincronizado: true } : e,
        ),
      })
      return { ok: true }
    },
    [aplicarYCachear, guardarEnCola, crearSolicitudMayordomo],
  )

  const eliminarEvento = useCallback<HatoContext['eliminarEvento']>(
    async (eventoId) => {
      const perfil = usuarioRef.current
      const fincaId = perfil?.fincaId
      if (!fincaId || !perfil || perfil.rol !== 'propietario') {
        return { ok: false, error: 'Solo el propietario puede eliminar eventos.' }
      }
      const actuales = datosRef.current
      const eventoActual = actuales.eventos.find((e) => e.id === eventoId)
      if (!eventoActual) {
        return { ok: false, error: 'No se encontró el evento.' }
      }
      const animal = actuales.animales.find((a) => a.id === eventoActual.animalId)
      if (!animal) {
        return { ok: false, error: 'No se encontró la vaca asociada.' }
      }

      const eventosRestantes = actuales.eventos.filter((e) => e.id !== eventoId)
      const eventosAnimal = eventosRestantes.filter((e) => e.animalId === animal.id)
      const alertasPrevias = actuales.alertas.filter((a) => a.animalId === animal.id)
      const recalculo = recalcularAnimal(animal, eventosAnimal, alertasPrevias)

      const payload = {
        eventoId,
        animalActualizado: recalculo.animal,
        alertasRecalculadas: recalculo.alertas,
      }
      const siguienteLocal: DatosHato = {
        ...actuales,
        animales: actuales.animales.map((a) =>
          a.id === animal.id ? recalculo.animal : a,
        ),
        eventos: eventosRestantes,
        alertas: [
          ...actuales.alertas.filter((a) => a.animalId !== animal.id),
          ...recalculo.alertas,
        ],
      }

      if (!navigator.onLine) {
        aplicarYCachear(perfil, siguienteLocal)
        await guardarEnCola(fincaId, 'ELIMINAR_EVENTO', payload)
        toast.info('Eliminación guardada en el dispositivo.')
        return { ok: true }
      }

      try {
        const supabase = createClient()
        const error = await ejecutarOperacionEnSupabase(supabase, {
          id: 'online',
          fincaId,
          tipo: 'ELIMINAR_EVENTO',
          payload,
          creadoEn: new Date().toISOString(),
        })
        if (error) {
          if (esErrorDeRed(error)) {
            aplicarYCachear(perfil, siguienteLocal)
            await guardarEnCola(fincaId, 'ELIMINAR_EVENTO', payload)
            toast.info('Eliminación guardada en el dispositivo.')
            return { ok: true }
          }
          return { ok: false, error: 'No se pudo eliminar el evento.' }
        }
      } catch (err) {
        if (esErrorDeRed(err)) {
          aplicarYCachear(perfil, siguienteLocal)
          await guardarEnCola(fincaId, 'ELIMINAR_EVENTO', payload)
          toast.info('Eliminación guardada en el dispositivo.')
          return { ok: true }
        }
        return { ok: false, error: 'No se pudo eliminar el evento.' }
      }

      aplicarYCachear(perfil, siguienteLocal)
      return { ok: true }
    },
    [aplicarYCachear, guardarEnCola],
  )

  const marcarHecha = useCallback<HatoContext['marcarHecha']>(
    async (alertaId) => {
      const perfil = usuarioRef.current
      const fincaId = perfil?.fincaId
      if (!fincaId || !perfil) {
        return { ok: false, error: 'Tu usuario no tiene una finca asignada.' }
      }
      const actuales = datosRef.current
      const alerta = actuales.alertas.find((a) => a.id === alertaId)
      if (!alerta) {
        return { ok: false, error: 'No se encontró la tarea.' }
      }

      if (perfil.rol === 'mayordomo') {
        const animal = actuales.animales.find((a) => a.id === alerta.animalId)
        const etiqueta = animal ? `#${animal.numero} · ${animal.nombre}` : ''
        return crearSolicitudMayordomo({
          tipo: 'MARCAR_HECHA',
          animalId: alerta.animalId,
          resumen: `Marcar hecha: ${alerta.tipo}${etiqueta ? ` en vaca ${etiqueta}` : ''}`,
          payload: { alertaId },
        })
      }

      // Hacer el secado deja a la vaca Seca y deja visible el parto probable
      if (alerta.tipo === 'Secado') {
        const resultado = await registrarEvento({
          animalId: alerta.animalId,
          tipo: 'Secado',
          fecha: hoy,
          detalle: '',
        })
        if (!resultado.ok) return resultado
        return { ok: true }
      }

      const siguienteLocal: DatosHato = {
        ...actuales,
        alertas: actuales.alertas.map((a) =>
          a.id === alertaId ? { ...a, estado: 'Hecha' } : a,
        ),
      }
      const payload = { alertaId }

      if (!navigator.onLine) {
        aplicarYCachear(perfil, siguienteLocal)
        await guardarEnCola(fincaId, 'MARCAR_HECHA', payload)
        toast.info('Tarea guardada en el dispositivo.')
        return { ok: true }
      }

      try {
        const supabase = createClient()
        const { error } = await supabase
          .from('alertas')
          .update({ estado: 'Hecha' })
          .eq('id', alertaId)
          .eq('finca_id', fincaId)
        if (error) {
          if (esErrorDeRed(error)) {
            aplicarYCachear(perfil, siguienteLocal)
            await guardarEnCola(fincaId, 'MARCAR_HECHA', payload)
            toast.info('Tarea guardada en el dispositivo.')
            return { ok: true }
          }
          return { ok: false, error: 'No se pudo marcar la tarea como hecha.' }
        }
      } catch (err) {
        if (esErrorDeRed(err)) {
          aplicarYCachear(perfil, siguienteLocal)
          await guardarEnCola(fincaId, 'MARCAR_HECHA', payload)
          toast.info('Tarea guardada en el dispositivo.')
          return { ok: true }
        }
        return { ok: false, error: 'No se pudo marcar la tarea como hecha.' }
      }

      aplicarYCachear(perfil, siguienteLocal)
      return { ok: true }
    },
    [hoy, registrarEvento, aplicarYCachear, guardarEnCola, crearSolicitudMayordomo],
  )

  const aprobarSolicitud = useCallback<HatoContext['aprobarSolicitud']>(
    async (solicitudId) => {
      const perfil = usuarioRef.current
      const fincaId = perfil?.fincaId
      if (!perfil || !fincaId || perfil.rol !== 'propietario') {
        return { ok: false, error: 'Solo el propietario puede aprobar solicitudes.' }
      }
      const solicitud = datosRef.current.solicitudes.find(
        (s) => s.id === solicitudId && s.estado === 'pendiente',
      )
      if (!solicitud) {
        return { ok: false, error: 'La solicitud ya no está pendiente.' }
      }

      const p = solicitud.payload
      let res: ResultadoSimple | ResultadoOperacion

      switch (solicitud.tipo) {
        case 'AGREGAR_VACA':
          res = await agregarVaca({
            numero: String(p.numero ?? ''),
            nombre: String(p.nombre ?? ''),
            raza: String(p.raza ?? ''),
            edad: Number(p.edad ?? 0),
            registro: p.registro as RegistroInicial,
          })
          break
        case 'EDITAR_VACA':
          res = await editarVaca(String(p.id ?? ''), {
            numero: String(p.numero ?? ''),
            nombre: String(p.nombre ?? ''),
            raza: String(p.raza ?? ''),
            edad: Number(p.edad ?? 0),
          })
          break
        case 'REGISTRAR_EVENTO':
          res = await registrarEvento({
            animalId: String(p.animalId ?? ''),
            tipo: p.tipo as TipoEvento,
            fecha: String(p.fecha ?? ''),
            detalle: String(p.detalle ?? ''),
          })
          break
        case 'EDITAR_EVENTO':
          res = await editarEvento(String(p.eventoId ?? ''), {
            fecha: String(p.fecha ?? ''),
            detalle: String(p.detalle ?? ''),
          })
          break
        case 'MARCAR_HECHA':
          res = await marcarHecha(String(p.alertaId ?? ''))
          break
      }

      if (!res.ok) return res

      const resueltoEn = new Date().toISOString()
      const supabase = createClient()
      const { error } = await supabase
        .from('solicitudes_cambio')
        .update({
          estado: 'aprobada',
          resuelto_por: perfil.id,
          resuelto_en: resueltoEn,
        })
        .eq('id', solicitudId)
        .eq('finca_id', fincaId)

      if (error) {
        return {
          ok: false,
          error: 'El cambio se aplicó, pero no se pudo actualizar la solicitud.',
        }
      }

      const actuales = datosRef.current
      aplicarYCachear(perfil, {
        ...actuales,
        solicitudes: actuales.solicitudes.map((s) =>
          s.id === solicitudId
            ? {
                ...s,
                estado: 'aprobada',
                resueltoPor: perfil.id,
                resueltoEn,
              }
            : s,
        ),
      })
      return { ok: true }
    },
    [
      agregarVaca,
      editarVaca,
      registrarEvento,
      editarEvento,
      marcarHecha,
      aplicarYCachear,
    ],
  )

  const rechazarSolicitud = useCallback<HatoContext['rechazarSolicitud']>(
    async (solicitudId, nota) => {
      const perfil = usuarioRef.current
      const fincaId = perfil?.fincaId
      if (!perfil || !fincaId || perfil.rol !== 'propietario') {
        return { ok: false, error: 'Solo el propietario puede rechazar solicitudes.' }
      }
      const notaLimpia = nota?.trim() || null
      const resueltoEn = new Date().toISOString()

      const supabase = createClient()
      const { error } = await supabase
        .from('solicitudes_cambio')
        .update({
          estado: 'rechazada',
          nota_propietario: notaLimpia,
          resuelto_por: perfil.id,
          resuelto_en: resueltoEn,
        })
        .eq('id', solicitudId)
        .eq('finca_id', fincaId)

      if (error) {
        return { ok: false, error: 'No se pudo rechazar la solicitud.' }
      }

      const actuales = datosRef.current
      aplicarYCachear(perfil, {
        ...actuales,
        solicitudes: actuales.solicitudes.map((s) =>
          s.id === solicitudId
            ? {
                ...s,
                estado: 'rechazada',
                notaPropietario: notaLimpia ?? undefined,
                resueltoPor: perfil.id,
                resueltoEn,
              }
            : s,
        ),
      })
      return { ok: true }
    },
    [aplicarYCachear],
  )

  const cancelarSolicitud = useCallback<HatoContext['cancelarSolicitud']>(
    async (solicitudId) => {
      const perfil = usuarioRef.current
      const fincaId = perfil?.fincaId
      if (!perfil || !fincaId) {
        return { ok: false, error: 'Tu usuario no tiene una finca asignada.' }
      }
      const solicitud = datosRef.current.solicitudes.find((s) => s.id === solicitudId)
      if (!solicitud || solicitud.estado !== 'pendiente') {
        return { ok: false, error: 'No se encontró la solicitud pendiente.' }
      }
      if (perfil.rol === 'mayordomo' && solicitud.solicitadoPor !== perfil.id) {
        return { ok: false, error: 'Solo puedes cancelar tus propias solicitudes.' }
      }

      const cola = await listarColaFinca(fincaId)
      const opEnCola = cola.find(
        (op) =>
          op.tipo === 'CREAR_SOLICITUD' &&
          op.payload.solicitud.id === solicitudId,
      )

      if (opEnCola) {
        await eliminarOperacionCola(opEnCola.id)
        setPendientes(await contarColaFinca(fincaId))
      } else {
        const supabase = createClient()
        const { error } = await supabase
          .from('solicitudes_cambio')
          .delete()
          .eq('id', solicitudId)
          .eq('finca_id', fincaId)
        if (error) {
          return { ok: false, error: 'No se pudo cancelar la solicitud.' }
        }
      }

      const actuales = datosRef.current
      aplicarYCachear(perfil, {
        ...actuales,
        solicitudes: actuales.solicitudes.filter((s) => s.id !== solicitudId),
      })
      return { ok: true }
    },
    [aplicarYCachear],
  )

  const valor = useMemo<HatoContext>(
    () => ({
      animales: datos.animales,
      eventos: datos.eventos,
      alertas: datos.alertas,
      solicitudes: datos.solicitudes,
      usuario,
      listo: authLista && (!usuario?.fincaId || hatoCargado),
      enLinea,
      pendientes,
      sincronizando,
      sincronizarAhora,
      hoy,
      iniciarSesion,
      salir,
      agregarVaca,
      editarVaca,
      darDeBajaVaca,
      reactivarVaca,
      registrarEvento,
      editarEvento,
      eliminarEvento,
      marcarHecha,
      aprobarSolicitud,
      rechazarSolicitud,
      cancelarSolicitud,
    }),
    [
      datos,
      usuario,
      authLista,
      hatoCargado,
      enLinea,
      pendientes,
      sincronizando,
      sincronizarAhora,
      hoy,
      iniciarSesion,
      salir,
      agregarVaca,
      editarVaca,
      darDeBajaVaca,
      reactivarVaca,
      registrarEvento,
      editarEvento,
      eliminarEvento,
      marcarHecha,
      aprobarSolicitud,
      rechazarSolicitud,
      cancelarSolicitud,
    ],
  )

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useHato() {
  const ctx = useContext(Contexto)
  if (!ctx) throw new Error('useHato debe usarse dentro de HatoProvider')
  return ctx
}
