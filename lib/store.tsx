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
import { aplicarEvento, eventosIniciales, recalcularAnimal } from './rules'
import { createClient } from './supabase/client'
import type {
  Alerta,
  Animal,
  Evento,
  Fecha,
  MotivoBaja,
  PerfilUsuario,
  RegistroInicial,
  Rol,
  TipoEvento,
} from './types'

interface DatosHato {
  animales: Animal[]
  eventos: Evento[]
  alertas: Alerta[]
}

const DATOS_VACIOS: DatosHato = {
  animales: [],
  eventos: [],
  alertas: [],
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

type ResultadoOperacion =
  | { ok: true; resumen: string }
  | { ok: false; error: string }

type ResultadoSimple = { ok: true } | { ok: false; error: string }

interface HatoContext extends DatosHato {
  usuario: PerfilUsuario | null
  listo: boolean
  enLinea: boolean
  pendientes: number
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

function tieneConfigSupabase() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  )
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
): Promise<string | null> {
  const { error: errorAnimal } = await supabase
    .from('animales')
    .update({
      estado: animal.estado,
      ultimo_parto: animal.ultimoParto ?? null,
      ultimo_servicio: animal.ultimoServicio ?? null,
    })
    .eq('id', animal.id)
    .eq('finca_id', fincaId)

  if (errorAnimal) {
    return 'No se pudo actualizar el estado de la vaca.'
  }

  const { error: errorBorrar } = await supabase
    .from('alertas')
    .delete()
    .eq('finca_id', fincaId)
    .eq('animal_id', animal.id)

  if (errorBorrar) {
    return 'No se pudieron actualizar las alertas de la vaca.'
  }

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
    if (errorInsertar) {
      return 'No se pudieron crear las alertas recalculadas.'
    }
  }

  return null
}

export function HatoProvider({ children }: { children: ReactNode }) {
  const [datos, setDatos] = useState<DatosHato>(DATOS_VACIOS)
  const [usuario, setUsuario] = useState<PerfilUsuario | null>(null)
  const [authLista, setAuthLista] = useState(false)
  const [hatoCargado, setHatoCargado] = useState(false)
  const [enLinea, setEnLinea] = useState(true)
  const [hoy, setHoy] = useState<Fecha>(() => hoyISO())
  const iniciandoRef = useRef(false)

  useEffect(() => {
    setHoy(hoyISO())
    setEnLinea(navigator.onLine)
    const subir = () => setEnLinea(true)
    const bajar = () => setEnLinea(false)
    window.addEventListener('online', subir)
    window.addEventListener('offline', bajar)
    return () => {
      window.removeEventListener('online', subir)
      window.removeEventListener('offline', bajar)
    }
  }, [])

  useEffect(() => {
    if (!tieneConfigSupabase()) {
      setAuthLista(true)
      return
    }

    const supabase = createClient()
    let cancelado = false

    async function hidratarSesion() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (cancelado) return
      if (!user) {
        setUsuario(null)
        setAuthLista(true)
        return
      }
      const perfil = await cargarPerfil(supabase, user.id)
      if (cancelado) return
      if (!perfil) {
        await supabase.auth.signOut()
        setUsuario(null)
      } else {
        setUsuario(perfil)
      }
      setAuthLista(true)
    }

    void hidratarSesion()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION' || iniciandoRef.current) return
      if (event === 'SIGNED_OUT' || !session?.user) {
        setUsuario(null)
        setDatos(DATOS_VACIOS)
        setHatoCargado(false)
        setAuthLista(true)
        return
      }
      if (
        event === 'SIGNED_IN' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED'
      ) {
        void cargarPerfil(supabase, session.user.id).then((perfil) => {
          if (cancelado) return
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
    const fincaId = usuario?.fincaId
    if (!fincaId || !usuario?.fincaActiva || !tieneConfigSupabase()) {
      setDatos(DATOS_VACIOS)
      setHatoCargado(true)
      return
    }

    let cancelado = false
    setHatoCargado(false)
    const supabase = createClient()

    async function cargarHato() {
      const [resAnimales, resEventos, resAlertas] = await Promise.all([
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
      ])

      if (cancelado) return

      if (resAnimales.error || resEventos.error || resAlertas.error) {
        toast.error('No se pudieron cargar los datos de la finca.')
        setDatos(DATOS_VACIOS)
      } else {
        setDatos({
          animales: (resAnimales.data as AnimalRow[]).map(mapAnimal),
          eventos: (resEventos.data as EventoRow[]).map(mapEvento),
          alertas: (resAlertas.data as AlertaRow[]).map(mapAlerta),
        })
      }
      setHatoCargado(true)
    }

    void cargarHato()

    return () => {
      cancelado = true
    }
  }, [authLista, usuario?.fincaId, usuario?.fincaActiva])

  const iniciarSesion = useCallback<HatoContext['iniciarSesion']>(
    async (email, password) => {
      if (!tieneConfigSupabase()) {
        return {
          ok: false,
          error: 'Falta configurar las variables de entorno de Supabase.',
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
    if (tieneConfigSupabase()) {
      const supabase = createClient()
      await supabase.auth.signOut()
    }
    setUsuario(null)
    setDatos(DATOS_VACIOS)
    setHatoCargado(false)
  }, [])

  const agregarVaca = useCallback<HatoContext['agregarVaca']>(
    async ({ numero, nombre, raza, edad, registro }) => {
      const fincaId = usuario?.fincaId
      if (!fincaId || !usuario) {
        return { ok: false, error: 'Tu usuario no tiene una finca asignada.' }
      }
      if (!usuario.fincaActiva) {
        return {
          ok: false,
          error: 'Tu finca está suspendida. Contacta al administrador.',
        }
      }
      const activas = datos.animales.filter((a) => a.activa)
      if (
        usuario.limiteAnimales !== null &&
        activas.length >= usuario.limiteAnimales
      ) {
        return {
          ok: false,
          error: `Alcanzaste el límite de ${usuario.limiteAnimales} animales de tu plan.`,
        }
      }
      const limpio = numero.trim()
      if (activas.some((a) => a.numero === limpio)) {
        return { ok: false, error: 'Ya existe una vaca activa con ese número' }
      }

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
          sincronizado: true,
        }
        const r = aplicarEvento(animal, evento, alertasAnimal)
        animal = r.animal
        alertasAnimal = r.alertas
        nuevosEventos.push(evento)
      }

      const supabase = createClient()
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

      if (errorAnimal) {
        return { ok: false, error: traducirErrorAnimal(errorAnimal) }
      }

      if (nuevosEventos.length > 0) {
        const { error: errorEventos } = await supabase.from('eventos').insert(
          nuevosEventos.map((e) => ({
            id: e.id,
            finca_id: fincaId,
            animal_id: e.animalId,
            tipo: e.tipo,
            fecha: e.fecha,
            detalle: e.detalle,
            creado_por: usuario.id,
          })),
        )
        if (errorEventos) {
          await supabase.from('animales').delete().eq('id', animal.id)
          return { ok: false, error: 'No se pudieron guardar los eventos iniciales.' }
        }
      }

      if (alertasAnimal.length > 0) {
        const { error: errorAlertas } = await supabase.from('alertas').insert(
          alertasAnimal.map((a) => ({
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
          return { ok: false, error: 'No se pudieron crear los avisos iniciales.' }
        }
      }

      setDatos((prev) => ({
        animales: [...prev.animales, animal],
        eventos: [...prev.eventos, ...nuevosEventos],
        alertas: [...prev.alertas, ...alertasAnimal],
      }))

      return { ok: true, resumen: textoAvisos(alertasAnimal, hoy) }
    },
    [datos.animales, usuario, hoy],
  )

  const editarVaca = useCallback<HatoContext['editarVaca']>(
    async (id, { numero, nombre, raza, edad }) => {
      const fincaId = usuario?.fincaId
      if (!fincaId || !usuario) {
        return { ok: false, error: 'Tu usuario no tiene una finca asignada.' }
      }
      if (!usuario.fincaActiva) {
        return {
          ok: false,
          error: 'Tu finca está suspendida. Contacta al administrador.',
        }
      }
      const limpio = numero.trim()
      const nombreLimpio = nombre.trim()
      const razaLimpia = raza.trim()

      const supabase = createClient()
      const { error } = await supabase
        .from('animales')
        .update({
          numero: limpio,
          nombre: nombreLimpio,
          raza: razaLimpia,
          edad,
        })
        .eq('id', id)
        .eq('finca_id', fincaId)

      if (error) {
        return { ok: false, error: traducirErrorAnimal(error) }
      }

      setDatos((prev) => ({
        ...prev,
        animales: prev.animales.map((a) =>
          a.id === id
            ? { ...a, numero: limpio, nombre: nombreLimpio, raza: razaLimpia, edad }
            : a,
        ),
      }))
      return { ok: true }
    },
    [usuario],
  )

  const darDeBajaVaca = useCallback<HatoContext['darDeBajaVaca']>(
    async (id, { motivo, fecha }) => {
      const fincaId = usuario?.fincaId
      if (!fincaId || !usuario || usuario.rol !== 'propietario') {
        return { ok: false, error: 'Solo el propietario puede dar de baja vacas.' }
      }

      const supabase = createClient()
      const { error: errorAnimal } = await supabase
        .from('animales')
        .update({
          activa: false,
          motivo_baja: motivo,
          fecha_baja: fecha,
        })
        .eq('id', id)
        .eq('finca_id', fincaId)

      if (errorAnimal) {
        return { ok: false, error: 'No se pudo dar de baja la vaca.' }
      }

      const { error: errorAlertas } = await supabase
        .from('alertas')
        .delete()
        .eq('finca_id', fincaId)
        .eq('animal_id', id)
        .eq('estado', 'Pendiente')

      if (errorAlertas) {
        return {
          ok: false,
          error: 'La vaca se dio de baja, pero no se pudieron limpiar sus avisos.',
        }
      }

      setDatos((prev) => ({
        ...prev,
        animales: prev.animales.map((a) =>
          a.id === id
            ? { ...a, activa: false, motivoBaja: motivo, fechaBaja: fecha }
            : a,
        ),
        alertas: prev.alertas.filter(
          (a) => !(a.animalId === id && a.estado === 'Pendiente'),
        ),
      }))
      return { ok: true }
    },
    [usuario],
  )

  const reactivarVaca = useCallback<HatoContext['reactivarVaca']>(
    async (id) => {
      const fincaId = usuario?.fincaId
      if (!fincaId || !usuario || usuario.rol !== 'propietario') {
        return { ok: false, error: 'Solo el propietario puede reactivar vacas.' }
      }

      const supabase = createClient()
      const { error } = await supabase
        .from('animales')
        .update({
          activa: true,
          motivo_baja: null,
          fecha_baja: null,
        })
        .eq('id', id)
        .eq('finca_id', fincaId)

      if (error) {
        return { ok: false, error: traducirErrorAnimal(error) }
      }

      setDatos((prev) => ({
        ...prev,
        animales: prev.animales.map((a) =>
          a.id === id
            ? { ...a, activa: true, motivoBaja: undefined, fechaBaja: undefined }
            : a,
        ),
      }))
      return { ok: true }
    },
    [usuario],
  )

  const registrarEvento = useCallback<HatoContext['registrarEvento']>(
    async ({ animalId, tipo, fecha, detalle }) => {
      const fincaId = usuario?.fincaId
      if (!fincaId || !usuario) {
        return { ok: false, error: 'Tu usuario no tiene una finca asignada.' }
      }
      const animal = datos.animales.find((a) => a.id === animalId)
      if (!animal) {
        return { ok: false, error: 'No se encontró esta vaca.' }
      }
      if (!animal.activa) {
        return {
          ok: false,
          error: 'No se pueden registrar eventos en una vaca dada de baja.',
        }
      }

      const evento: Evento = {
        id: crypto.randomUUID(),
        animalId,
        tipo,
        fecha,
        detalle,
        sincronizado: true,
      }
      const r = aplicarEvento(animal, evento, datos.alertas)
      const supabase = createClient()

      const { error: errorEvento } = await supabase.from('eventos').insert({
        id: evento.id,
        finca_id: fincaId,
        animal_id: evento.animalId,
        tipo: evento.tipo,
        fecha: evento.fecha,
        detalle: evento.detalle,
        creado_por: usuario.id,
      })
      if (errorEvento) {
        return { ok: false, error: 'No se pudo registrar el evento. Intente de nuevo.' }
      }

      const { error: errorAnimal } = await supabase
        .from('animales')
        .update({
          estado: r.animal.estado,
          ultimo_parto: r.animal.ultimoParto ?? null,
          ultimo_servicio: r.animal.ultimoServicio ?? null,
        })
        .eq('id', animalId)
        .eq('finca_id', fincaId)
      if (errorAnimal) {
        return {
          ok: false,
          error: 'No se pudo actualizar el estado de la vaca. Recargue la página.',
        }
      }

      if (tipo === 'Secado') {
        const { error: errorSecado } = await supabase
          .from('alertas')
          .update({ estado: 'Hecha' })
          .eq('finca_id', fincaId)
          .eq('animal_id', animalId)
          .eq('tipo', 'Secado')
          .eq('estado', 'Pendiente')
        if (errorSecado) {
          return { ok: false, error: 'No se pudo actualizar el aviso de secado.' }
        }
      } else {
        const { error: errorBorrar } = await supabase
          .from('alertas')
          .delete()
          .eq('finca_id', fincaId)
          .eq('animal_id', animalId)
          .eq('estado', 'Pendiente')
        if (errorBorrar) {
          return { ok: false, error: 'No se pudieron actualizar los avisos.' }
        }
      }

      if (r.nuevas.length > 0) {
        const { error: errorInsertar } = await supabase.from('alertas').insert(
          r.nuevas.map((a) => ({
            id: a.id,
            finca_id: fincaId,
            animal_id: a.animalId,
            tipo: a.tipo,
            fecha: a.fecha,
            estado: a.estado,
          })),
        )
        if (errorInsertar) {
          return { ok: false, error: 'No se pudieron crear los nuevos avisos.' }
        }
      }

      setDatos((prev) => ({
        animales: prev.animales.map((a) => (a.id === animalId ? r.animal : a)),
        eventos: [...prev.eventos, evento],
        alertas: r.alertas,
      }))

      return { ok: true, resumen: textoAvisos(r.nuevas, hoy) }
    },
    [datos.animales, datos.alertas, usuario, hoy],
  )

  const editarEvento = useCallback<HatoContext['editarEvento']>(
    async (eventoId, { fecha, detalle }) => {
      const fincaId = usuario?.fincaId
      if (!fincaId || !usuario) {
        return { ok: false, error: 'Tu usuario no tiene una finca asignada.' }
      }
      const eventoActual = datos.eventos.find((e) => e.id === eventoId)
      if (!eventoActual) {
        return { ok: false, error: 'No se encontró el evento.' }
      }
      const animal = datos.animales.find((a) => a.id === eventoActual.animalId)
      if (!animal) {
        return { ok: false, error: 'No se encontró la vaca asociada.' }
      }

      const detalleLimpio = detalle.trim()
      const eventosActualizados = datos.eventos.map((e) =>
        e.id === eventoId ? { ...e, fecha, detalle: detalleLimpio } : e,
      )
      const eventosAnimal = eventosActualizados.filter((e) => e.animalId === animal.id)
      const alertasPrevias = datos.alertas.filter((a) => a.animalId === animal.id)
      const recalculo = recalcularAnimal(animal, eventosAnimal, alertasPrevias)

      const supabase = createClient()
      const { error: errorEvento } = await supabase
        .from('eventos')
        .update({ fecha, detalle: detalleLimpio })
        .eq('id', eventoId)
        .eq('finca_id', fincaId)

      if (errorEvento) {
        return { ok: false, error: 'No se pudo actualizar el evento.' }
      }

      const errorSync = await sincronizarRecalculo(
        supabase,
        fincaId,
        recalculo.animal,
        recalculo.alertas,
      )
      if (errorSync) return { ok: false, error: errorSync }

      setDatos((prev) => ({
        animales: prev.animales.map((a) =>
          a.id === animal.id ? recalculo.animal : a,
        ),
        eventos: eventosActualizados,
        alertas: [
          ...prev.alertas.filter((a) => a.animalId !== animal.id),
          ...recalculo.alertas,
        ],
      }))
      return { ok: true }
    },
    [datos.animales, datos.eventos, datos.alertas, usuario],
  )

  const eliminarEvento = useCallback<HatoContext['eliminarEvento']>(
    async (eventoId) => {
      const fincaId = usuario?.fincaId
      if (!fincaId || !usuario) {
        return { ok: false, error: 'Tu usuario no tiene una finca asignada.' }
      }
      const eventoActual = datos.eventos.find((e) => e.id === eventoId)
      if (!eventoActual) {
        return { ok: false, error: 'No se encontró el evento.' }
      }
      const animal = datos.animales.find((a) => a.id === eventoActual.animalId)
      if (!animal) {
        return { ok: false, error: 'No se encontró la vaca asociada.' }
      }

      const eventosRestantes = datos.eventos.filter((e) => e.id !== eventoId)
      const eventosAnimal = eventosRestantes.filter((e) => e.animalId === animal.id)
      const alertasPrevias = datos.alertas.filter((a) => a.animalId === animal.id)
      const recalculo = recalcularAnimal(animal, eventosAnimal, alertasPrevias)

      const supabase = createClient()
      const { error: errorEliminar } = await supabase
        .from('eventos')
        .delete()
        .eq('id', eventoId)
        .eq('finca_id', fincaId)

      if (errorEliminar) {
        return { ok: false, error: 'No se pudo eliminar el evento.' }
      }

      const errorSync = await sincronizarRecalculo(
        supabase,
        fincaId,
        recalculo.animal,
        recalculo.alertas,
      )
      if (errorSync) return { ok: false, error: errorSync }

      setDatos((prev) => ({
        animales: prev.animales.map((a) =>
          a.id === animal.id ? recalculo.animal : a,
        ),
        eventos: eventosRestantes,
        alertas: [
          ...prev.alertas.filter((a) => a.animalId !== animal.id),
          ...recalculo.alertas,
        ],
      }))
      return { ok: true }
    },
    [datos.animales, datos.eventos, datos.alertas, usuario],
  )

  const marcarHecha = useCallback<HatoContext['marcarHecha']>(
    async (alertaId) => {
      const fincaId = usuario?.fincaId
      if (!fincaId || !usuario) {
        return { ok: false, error: 'Tu usuario no tiene una finca asignada.' }
      }
      const alerta = datos.alertas.find((a) => a.id === alertaId)
      if (!alerta) {
        return { ok: false, error: 'No se encontró la tarea.' }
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

      const supabase = createClient()
      const { error } = await supabase
        .from('alertas')
        .update({ estado: 'Hecha' })
        .eq('id', alertaId)
        .eq('finca_id', fincaId)

      if (error) {
        return { ok: false, error: 'No se pudo marcar la tarea como hecha.' }
      }

      setDatos((prev) => ({
        ...prev,
        alertas: prev.alertas.map((a) =>
          a.id === alertaId ? { ...a, estado: 'Hecha' } : a,
        ),
      }))
      return { ok: true }
    },
    [datos.alertas, usuario, hoy, registrarEvento],
  )

  const valor = useMemo<HatoContext>(
    () => ({
      animales: datos.animales,
      eventos: datos.eventos,
      alertas: datos.alertas,
      usuario,
      listo: authLista && (!usuario?.fincaId || hatoCargado),
      enLinea,
      pendientes: 0,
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
    }),
    [
      datos,
      usuario,
      authLista,
      hatoCargado,
      enLinea,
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
    ],
  )

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useHato() {
  const ctx = useContext(Contexto)
  if (!ctx) throw new Error('useHato debe usarse dentro de HatoProvider')
  return ctx
}
