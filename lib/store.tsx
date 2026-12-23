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
import { formatearFecha, hoy as hoyISO } from './fechas'
import { aplicarEvento, eventosIniciales } from './rules'
import { crearDatosEjemplo } from './seed'
import { createClient } from './supabase/client'
import type {
  Alerta,
  Animal,
  Evento,
  Fecha,
  PerfilUsuario,
  RegistroInicial,
  Rol,
  TipoEvento,
} from './types'

const CLAVE = 'hatoalerta:v3'
const NOMBRE_ELIMINADO = 'Estrella'

function sinEliminadas(datos: DatosHato): DatosHato {
  const ids = new Set(
    datos.animales.filter((a) => a.nombre === NOMBRE_ELIMINADO).map((a) => a.id),
  )
  if (ids.size === 0) return datos
  return {
    animales: datos.animales.filter((a) => !ids.has(a.id)),
    eventos: datos.eventos.filter((e) => !ids.has(e.animalId)),
    alertas: datos.alertas.filter((a) => !ids.has(a.animalId)),
  }
}

interface DatosHato {
  animales: Animal[]
  eventos: Evento[]
  alertas: Alerta[]
}

interface HatoContext extends DatosHato {
  usuario: PerfilUsuario | null
  listo: boolean
  enLinea: boolean
  pendientes: number
  hoy: Fecha
  iniciarSesion: (
    email: string,
    password: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  salir: () => Promise<void>
  agregarVaca: (v: {
    numero: string
    nombre: string
    raza: string
    edad: number
    registro: RegistroInicial
  }) => { ok: true; resumen: string } | { ok: false; error: string }
  registrarEvento: (e: {
    animalId: string
    tipo: TipoEvento
    fecha: Fecha
    detalle: string
  }) => string
  marcarHecha: (alertaId: string) => void
}

const Contexto = createContext<HatoContext | null>(null)

function nuevoId(prefijo: string) {
  return `${prefijo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function textoAvisos(nuevas: Alerta[], hoy: Fecha): string {
  return nuevas
    .map((a) =>
      a.fecha === hoy ? `${a.tipo}: hoy` : `${a.tipo}: ${formatearFecha(a.fecha)}`,
    )
    .join(' · ')
}

function cargar(hoy: Fecha): DatosHato {
  try {
    const crudo = localStorage.getItem(CLAVE)
    if (crudo) {
      const parsed = JSON.parse(crudo) as Partial<DatosHato>
      if (
        Array.isArray(parsed.animales) &&
        Array.isArray(parsed.eventos) &&
        Array.isArray(parsed.alertas)
      ) {
        return sinEliminadas({
          animales: parsed.animales,
          eventos: parsed.eventos,
          alertas: parsed.alertas,
        })
      }
    }
  } catch {
    // datos dañados: se vuelve a crear el ejemplo
  }
  return sinEliminadas(crearDatosEjemplo(hoy))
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
  if (perfil.finca_id) {
    const { data: finca } = await supabase
      .from('fincas')
      .select('nombre')
      .eq('id', perfil.finca_id)
      .maybeSingle()
    fincaNombre = finca?.nombre ?? null
  }

  return {
    id: perfil.id,
    nombre: perfil.nombre,
    rol: perfil.rol as Rol,
    fincaId: perfil.finca_id,
    fincaNombre,
  }
}

export function HatoProvider({ children }: { children: ReactNode }) {
  const [datos, setDatos] = useState<DatosHato | null>(null)
  const [usuario, setUsuario] = useState<PerfilUsuario | null>(null)
  const [authLista, setAuthLista] = useState(false)
  const [enLinea, setEnLinea] = useState(true)
  const [hoy, setHoy] = useState<Fecha>(() => hoyISO())
  const iniciandoRef = useRef(false)

  useEffect(() => {
    const fecha = hoyISO()
    setHoy(fecha)
    setDatos(cargar(fecha))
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
        setAuthLista(true)
        return
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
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
    if (datos) localStorage.setItem(CLAVE, JSON.stringify(datos))
  }, [datos])

  useEffect(() => {
    if (!enLinea) return
    setDatos((d) =>
      d && d.eventos.some((e) => !e.sincronizado)
        ? { ...d, eventos: d.eventos.map((e) => ({ ...e, sincronizado: true })) }
        : d,
    )
  }, [enLinea, datos?.eventos])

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
        return { ok: true }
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
  }, [])

  const agregarVaca = useCallback<HatoContext['agregarVaca']>(
    ({ numero, nombre, raza, edad, registro }) => {
      const limpio = numero.trim()
      if (!datos) return { ok: false, error: 'Intente de nuevo' }
      if (datos.animales.some((a) => a.numero === limpio)) {
        return { ok: false, error: 'Ya existe una vaca con ese número' }
      }
      let animal: Animal = {
        id: nuevoId('vaca'),
        numero: limpio,
        nombre: nombre.trim(),
        raza: raza.trim(),
        edad,
        estado: 'Vacía',
      }
      let alertas = datos.alertas
      const nuevosEventos: Evento[] = []
      let nuevas: Alerta[] = []
      for (const inicial of eventosIniciales(registro)) {
        const evento: Evento = {
          id: nuevoId('ev'),
          animalId: animal.id,
          tipo: inicial.tipo,
          fecha: inicial.fecha,
          detalle: inicial.detalle,
          sincronizado: enLinea,
        }
        const r = aplicarEvento(animal, evento, alertas)
        animal = r.animal
        alertas = r.alertas
        nuevas = r.nuevas
        nuevosEventos.push(evento)
      }
      setDatos({
        ...datos,
        animales: [...datos.animales, animal],
        eventos: [...datos.eventos, ...nuevosEventos],
        alertas,
      })
      return { ok: true, resumen: textoAvisos(nuevas, hoy) }
    },
    [datos, enLinea, hoy],
  )

  const registrarEvento = useCallback<HatoContext['registrarEvento']>(
    ({ animalId, tipo, fecha, detalle }) => {
      if (!datos) return ''
      const animal = datos.animales.find((a) => a.id === animalId)
      if (!animal) return ''
      const evento: Evento = {
        id: nuevoId('ev'),
        animalId,
        tipo,
        fecha,
        detalle,
        sincronizado: enLinea,
      }
      const r = aplicarEvento(animal, evento, datos.alertas)
      setDatos({
        ...datos,
        animales: datos.animales.map((a) => (a.id === animalId ? r.animal : a)),
        eventos: [...datos.eventos, evento],
        alertas: r.alertas,
      })
      return textoAvisos(r.nuevas, hoy)
    },
    [datos, enLinea, hoy],
  )

  const marcarHecha = useCallback(
    (alertaId: string) => {
      setDatos((d) => {
        if (!d) return d
        const alerta = d.alertas.find((a) => a.id === alertaId)
        if (!alerta) return d
        const animal = d.animales.find((a) => a.id === alerta.animalId)
        // Hacer el secado deja a la vaca Seca y deja visible el parto probable
        if (alerta.tipo === 'Secado' && animal) {
          const evento: Evento = {
            id: nuevoId('ev'),
            animalId: animal.id,
            tipo: 'Secado',
            fecha: hoy,
            detalle: '',
            sincronizado: enLinea,
          }
          const r = aplicarEvento(animal, evento, d.alertas)
          return {
            ...d,
            animales: d.animales.map((a) => (a.id === animal.id ? r.animal : a)),
            eventos: [...d.eventos, evento],
            alertas: r.alertas,
          }
        }
        return {
          ...d,
          alertas: d.alertas.map((a) =>
            a.id === alertaId ? { ...a, estado: 'Hecha' } : a,
          ),
        }
      })
    },
    [enLinea, hoy],
  )

  const valor = useMemo<HatoContext>(
    () => ({
      animales: datos?.animales ?? [],
      eventos: datos?.eventos ?? [],
      alertas: datos?.alertas ?? [],
      usuario,
      listo: datos !== null && authLista,
      enLinea,
      pendientes: datos?.eventos.filter((e) => !e.sincronizado).length ?? 0,
      hoy,
      iniciarSesion,
      salir,
      agregarVaca,
      registrarEvento,
      marcarHecha,
    }),
    [
      datos,
      usuario,
      authLista,
      enLinea,
      hoy,
      iniciarSesion,
      salir,
      agregarVaca,
      registrarEvento,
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
