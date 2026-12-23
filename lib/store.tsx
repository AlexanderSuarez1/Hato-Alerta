'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { formatearFecha, hoy as hoyISO } from './fechas'
import { aplicarEvento, eventosIniciales } from './rules'
import { crearDatosEjemplo } from './seed'
import type {
  Alerta,
  Animal,
  Evento,
  Fecha,
  RegistroInicial,
  Rol,
  TipoEvento,
} from './types'

const CLAVE = 'hatoalerta:v3'
const NOMBRE_ELIMINADO = 'Estrella'

function sinEliminadas(datos: Datos): Datos {
  const ids = new Set(
    datos.animales.filter((a) => a.nombre === NOMBRE_ELIMINADO).map((a) => a.id),
  )
  if (ids.size === 0) return datos
  return {
    ...datos,
    animales: datos.animales.filter((a) => !ids.has(a.id)),
    eventos: datos.eventos.filter((e) => !ids.has(e.animalId)),
    alertas: datos.alertas.filter((a) => !ids.has(a.animalId)),
  }
}

interface Datos {
  animales: Animal[]
  eventos: Evento[]
  alertas: Alerta[]
  usuario: Rol | null
}

interface HatoContext extends Datos {
  listo: boolean
  enLinea: boolean
  pendientes: number
  hoy: Fecha
  entrar: (rol: Rol) => void
  salir: () => void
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

function cargar(hoy: Fecha): Datos {
  try {
    const crudo = localStorage.getItem(CLAVE)
    if (crudo) return sinEliminadas(JSON.parse(crudo) as Datos)
  } catch {
    // datos dañados: se vuelve a crear el ejemplo
  }
  return sinEliminadas({ ...crearDatosEjemplo(hoy), usuario: null })
}

export function HatoProvider({ children }: { children: ReactNode }) {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [enLinea, setEnLinea] = useState(true)
  const [hoy, setHoy] = useState<Fecha>(() => hoyISO())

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

  const entrar = useCallback(
    (rol: Rol) => setDatos((d) => (d ? { ...d, usuario: rol } : d)),
    [],
  )
  const salir = useCallback(
    () => setDatos((d) => (d ? { ...d, usuario: null } : d)),
    [],
  )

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
      usuario: datos?.usuario ?? null,
      listo: datos !== null,
      enLinea,
      pendientes: datos?.eventos.filter((e) => !e.sincronizado).length ?? 0,
      hoy,
      entrar,
      salir,
      agregarVaca,
      registrarEvento,
      marcarHecha,
    }),
    [datos, enLinea, hoy, entrar, salir, agregarVaca, registrarEvento, marcarHecha],
  )

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useHato() {
  const ctx = useContext(Contexto)
  if (!ctx) throw new Error('useHato debe usarse dentro de HatoProvider')
  return ctx
}
