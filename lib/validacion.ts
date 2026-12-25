import { formatearFecha } from './fechas'
import {
  RAZAS,
  type Animal,
  type Evento,
  type Fecha,
  type RegistroInicial,
  type TipoEvento,
} from './types'

const SOLO_LETRAS = /^\p{L}+(?: \p{L}+)*$/u

export function etiquetaVaca(a: Pick<Animal, 'numero' | 'nombre'>): string {
  return `${a.numero} · ${a.nombre}`
}

export function nombreCorto(nombre: string): string {
  return nombre.length > 8 ? `${nombre.slice(0, 8)}…` : nombre
}

export function etiquetaAviso(a: Pick<Animal, 'numero' | 'nombre'>): string {
  return `${a.numero} ${nombreCorto(a.nombre)}`
}

export interface ErroresVaca {
  numero?: string
  nombre?: string
  raza?: string
  edad?: string
}

export function validarVaca(
  v: { numero: string; nombre: string; raza: string; edad: string },
  animales: Animal[],
  excludeId?: string,
): ErroresVaca {
  const errores: ErroresVaca = {}

  const numero = v.numero.trim()
  if (!numero) errores.numero = 'Escriba el número de la vaca'
  else if (
    animales.some(
      (a) => a.activa && a.id !== excludeId && a.numero.trim() === numero,
    )
  ) {
    errores.numero = 'Ya existe una vaca activa con ese número'
  }

  const nombre = v.nombre.trim()
  if (!nombre) errores.nombre = 'Escriba el nombre de la vaca'
  else if (!SOLO_LETRAS.test(nombre) || nombre.length < 2 || nombre.length > 30) {
    errores.nombre = 'El nombre debe tener solo letras, entre 2 y 30'
  }

  if (!v.raza || !(RAZAS as readonly string[]).includes(v.raza)) {
    errores.raza = 'Elija una raza'
  }

  const edadTexto = v.edad.trim()
  if (!edadTexto) errores.edad = 'Escriba la edad en años'
  else {
    const edad = Number(edadTexto)
    if (!Number.isInteger(edad) || edad < 1 || edad > 20) {
      errores.edad = 'La edad debe ser un número entero entre 1 y 20 años'
    }
  }

  return errores
}

export interface ErroresRegistro {
  estado?: string
  fechaParto?: string
  fechaCelo?: string
  fechaServicio?: string
  tipoServicio?: string
  fechaTacto?: string
}

function fechaNoFutura(fecha: Fecha, hoy: Fecha, mensajeVacio: string | null) {
  if (!fecha) return mensajeVacio ?? undefined
  if (fecha > hoy) return 'La fecha no puede ser futura'
  return undefined
}

export function validarRegistro(r: RegistroInicial, hoy: Fecha): ErroresRegistro {
  const errores: ErroresRegistro = {}
  const poner = <K extends keyof ErroresRegistro>(campo: K, texto?: string) => {
    if (texto) errores[campo] = texto
  }

  switch (r.estado) {
    case '':
      errores.estado = 'Elija el estado de la vaca'
      break
    case 'Vacía':
      poner('fechaParto', fechaNoFutura(r.fechaParto, hoy, null))
      break
    case 'En celo':
      poner('fechaCelo', fechaNoFutura(r.fechaCelo, hoy, 'Indique la fecha del celo'))
      break
    case 'Servida':
      poner(
        'fechaServicio',
        fechaNoFutura(r.fechaServicio, hoy, 'Indique la fecha del servicio'),
      )
      if (!OPCIONES_DETALLE.Servicio?.includes(r.tipoServicio)) {
        errores.tipoServicio = MENSAJE_DETALLE.Servicio
      }
      break
    case 'Preñada':
      poner(
        'fechaServicio',
        fechaNoFutura(r.fechaServicio, hoy, 'Indique la fecha del servicio'),
      )
      poner(
        'fechaTacto',
        fechaNoFutura(r.fechaTacto, hoy, 'Indique la fecha del tacto'),
      )
      if (!errores.fechaServicio && !errores.fechaTacto && r.fechaTacto < r.fechaServicio) {
        errores.fechaTacto = 'El tacto no puede ser anterior al servicio'
      }
      break
  }

  return errores
}

export interface ErroresEvento {
  tipo?: string
  fecha?: string
  detalle?: string
}

export const OPCIONES_DETALLE: Partial<Record<TipoEvento, string[]>> = {
  Servicio: ['Monta', 'IA'],
  Tacto: ['Sí', 'No'],
  Parto: ['Hembra', 'Macho'],
}

export const MENSAJE_DETALLE: Partial<Record<TipoEvento, string>> = {
  Servicio: 'Elija Monta o IA',
  Tacto: 'Indique si está preñada: Sí o No',
  Parto: 'Indique la cría: Hembra o Macho',
}

export function validarEvento(
  e: { tipo: TipoEvento; fecha: Fecha; detalle: string },
  animal: Animal,
  eventosAnimal: Evento[],
  hoy: Fecha,
): ErroresEvento {
  const errores: ErroresEvento = {}

  if (e.tipo === 'Tacto' && animal.estado !== 'Servida') {
    errores.tipo = 'Primero registre un servicio'
  }
  if (e.tipo === 'Parto') {
    const tuvoParto =
      Boolean(animal.ultimoParto) || eventosAnimal.some((x) => x.tipo === 'Parto')
    const gestando = animal.estado === 'Preñada' || animal.estado === 'Seca'
    if (tuvoParto && !gestando) {
      errores.tipo = 'Solo se puede registrar un parto si la vaca está preñada'
    }
  }
  if (e.tipo === 'Secado' && animal.estado !== 'Preñada') {
    errores.tipo = 'Solo se puede secar una vaca preñada'
  }

  if (!e.fecha) errores.fecha = 'Indique la fecha'
  else if (e.fecha > hoy) errores.fecha = 'La fecha no puede ser futura'
  else {
    const ultimo = eventosAnimal.reduce<Fecha | null>(
      (max, x) => (max === null || x.fecha > max ? x.fecha : max),
      null,
    )
    if (ultimo && e.fecha < ultimo) {
      errores.fecha = `No puede ser anterior al último evento (${formatearFecha(ultimo)})`
    } else if (eventosAnimal.some((x) => x.tipo === e.tipo && x.fecha === e.fecha)) {
      errores.fecha = `Ya hay un ${e.tipo.toLowerCase()} registrado en esa fecha`
    }
  }

  const opciones = OPCIONES_DETALLE[e.tipo]
  if (opciones && !opciones.includes(e.detalle)) {
    errores.detalle = MENSAJE_DETALLE[e.tipo]
  }

  return errores
}
