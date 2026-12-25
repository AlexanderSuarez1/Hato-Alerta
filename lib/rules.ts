import { diasEntre, sumarDias } from './fechas'
import type {
  Alerta,
  Animal,
  Evento,
  Fecha,
  RegistroInicial,
  TipoAlerta,
  TipoEvento,
} from './types'

export const CONFIG = {
  espera: 50,
  celo: 21,
  tacto: 40,
  gestacion: 283,
  secado: 60,
  umbralDA: 120,
}

function nuevaAlerta(
  animalId: string,
  tipo: TipoAlerta,
  fecha: Fecha,
): Alerta {
  return { id: crypto.randomUUID(), animalId, tipo, fecha, estado: 'Pendiente' }
}

export interface ResultadoEvento {
  animal: Animal
  alertas: Alerta[]
  nuevas: Alerta[]
}

export function aplicarEvento(
  animal: Animal,
  evento: Evento,
  alertasActuales: Alerta[],
): ResultadoEvento {
  // El secado conserva el resto de avisos (Parto probable); los demás eventos los reemplazan
  const conservadas: Alerta[] =
    evento.tipo === 'Secado'
      ? alertasActuales.map((a) =>
          a.animalId === animal.id && a.estado === 'Pendiente' && a.tipo === 'Secado'
            ? { ...a, estado: 'Hecha' }
            : a,
        )
      : alertasActuales.filter(
          (a) => !(a.animalId === animal.id && a.estado === 'Pendiente'),
        )
  const nuevas: Alerta[] = []
  let actualizado: Animal = animal

  switch (evento.tipo) {
    case 'Parto':
      actualizado = { ...animal, estado: 'Vacía', ultimoParto: evento.fecha }
      nuevas.push(
        nuevaAlerta(
          animal.id,
          'Fin de espera',
          sumarDias(evento.fecha, CONFIG.espera),
        ),
      )
      break
    case 'Celo':
      actualizado = { ...animal, estado: 'Vigilancia celo' }
      nuevas.push(
        nuevaAlerta(
          animal.id,
          'Próximo celo',
          sumarDias(evento.fecha, CONFIG.celo),
        ),
      )
      break
    case 'Servicio':
      actualizado = { ...animal, estado: 'Servida', ultimoServicio: evento.fecha }
      nuevas.push(
        nuevaAlerta(
          animal.id,
          'Tacto',
          sumarDias(evento.fecha, CONFIG.tacto),
        ),
      )
      break
    case 'Tacto':
      if (evento.detalle === 'Sí') {
        const servicio =
          animal.ultimoServicio ?? sumarDias(evento.fecha, -CONFIG.tacto)
        const parto = sumarDias(servicio, CONFIG.gestacion)
        actualizado = { ...animal, estado: 'Preñada' }
        nuevas.push(
          nuevaAlerta(
            animal.id,
            'Secado',
            sumarDias(parto, -CONFIG.secado),
          ),
          nuevaAlerta(animal.id, 'Parto probable', parto),
        )
      } else {
        actualizado = { ...animal, estado: 'Vigilancia celo' }
        nuevas.push(nuevaAlerta(animal.id, 'Vigilar celo', evento.fecha))
      }
      break
    case 'Secado':
      actualizado = { ...animal, estado: 'Seca' }
      break
  }

  return { animal: actualizado, alertas: [...conservadas, ...nuevas], nuevas }
}

function estaGestando(animal: Animal): boolean {
  return animal.estado === 'Preñada' || animal.estado === 'Seca'
}

// Días desde el último parto; null si está preñada o seca
export function diasAbiertos(animal: Animal, hoy: Fecha): number | null {
  if (estaGestando(animal) || !animal.ultimoParto) return null
  return Math.max(0, diasEntre(animal.ultimoParto, hoy))
}

export function enRiesgo(animal: Animal, hoy: Fecha): boolean {
  const da = diasAbiertos(animal, hoy)
  return da !== null && da > CONFIG.umbralDA
}

export type NivelAlerta = 'vencida' | 'proxima' | 'normal'

// Vencida si ya pasó; próxima si vence hoy o en los próximos 3 días
export function nivelAlerta(alerta: Alerta, hoy: Fecha): NivelAlerta {
  const dias = diasEntre(hoy, alerta.fecha)
  if (dias < 0) return 'vencida'
  if (dias <= 3) return 'proxima'
  return 'normal'
}

export function ordenarAlertas(alertas: Alerta[]): Alerta[] {
  return [...alertas].sort((a, b) => a.fecha.localeCompare(b.fecha))
}

export interface ResumenHato {
  total: number
  prenadas: number
  vacias: number
  enRiesgo: number
  promedioDA: number | null
}

export function resumenHato(animales: Animal[], hoy: Fecha): ResumenHato {
  const das = animales
    .map((a) => diasAbiertos(a, hoy))
    .filter((d): d is number => d !== null)
  return {
    total: animales.length,
    prenadas: animales.filter(estaGestando).length,
    vacias: animales.filter((a) => !estaGestando(a)).length,
    enRiesgo: animales.filter((a) => enRiesgo(a, hoy)).length,
    promedioDA: das.length
      ? Math.round(das.reduce((s, d) => s + d, 0) / das.length)
      : null,
  }
}

export interface PasoSiguiente {
  tipo: TipoEvento
  etiqueta: string
}

export function siguientePaso(animal: Animal): PasoSiguiente {
  switch (animal.estado) {
    case 'Servida':
      return { tipo: 'Tacto', etiqueta: 'Registrar tacto' }
    case 'Preñada':
      return { tipo: 'Secado', etiqueta: 'Registrar secado' }
    case 'Seca':
      return { tipo: 'Parto', etiqueta: 'Registrar parto' }
    default:
      return { tipo: 'Servicio', etiqueta: 'Registrar servicio' }
  }
}

export function proximaAlerta(alertas: Alerta[], animalId: string): Alerta | null {
  const pendientes = ordenarAlertas(
    alertas.filter((a) => a.animalId === animalId && a.estado === 'Pendiente'),
  )
  return pendientes[0] ?? null
}

export interface EventoInicial {
  tipo: TipoEvento
  fecha: Fecha
  detalle: string
}

export function eventosIniciales(r: RegistroInicial): EventoInicial[] {
  switch (r.estado) {
    case 'Vacía':
      return r.fechaParto
        ? [{ tipo: 'Parto', fecha: r.fechaParto, detalle: '' }]
        : []
    case 'En celo':
      return [{ tipo: 'Celo', fecha: r.fechaCelo, detalle: '' }]
    case 'Servida':
      return [{ tipo: 'Servicio', fecha: r.fechaServicio, detalle: r.tipoServicio }]
    case 'Preñada':
      return [
        { tipo: 'Servicio', fecha: r.fechaServicio, detalle: '' },
        { tipo: 'Tacto', fecha: r.fechaTacto, detalle: 'Sí' },
      ]
    default:
      return []
  }
}

export function fechasPrenez(
  servicio: Fecha,
  hoy: Fecha,
): { secado: Fecha; diasSecado: number; parto: Fecha } {
  const parto = sumarDias(servicio, CONFIG.gestacion)
  const secado = sumarDias(parto, -CONFIG.secado)
  return { secado, diasSecado: diasEntre(hoy, secado), parto }
}

export function recalcularAnimal(
  animalBase: Animal,
  eventosAnimal: Evento[],
  alertasPrevias: Alerta[],
): { animal: Animal; alertas: Alerta[] } {
  const ordenados = eventosAnimal
    .map((evento, indice) => ({ evento, indice }))
    .sort(
      (a, b) =>
        a.evento.fecha.localeCompare(b.evento.fecha) || a.indice - b.indice,
    )
    .map((item) => item.evento)

  let animal: Animal = {
    ...animalBase,
    estado: 'Vacía',
    ultimoParto: undefined,
    ultimoServicio: undefined,
  }
  let alertas: Alerta[] = []

  for (const evento of ordenados) {
    const resultado = aplicarEvento(animal, evento, alertas)
    animal = resultado.animal
    alertas = resultado.alertas
  }

  const hechasPrevias = new Set(
    alertasPrevias
      .filter((a) => a.animalId === animalBase.id && a.estado === 'Hecha')
      .map((a) => `${a.tipo}|${a.fecha}`),
  )

  const alertasAjustadas = alertas.map((a) =>
    hechasPrevias.has(`${a.tipo}|${a.fecha}`)
      ? { ...a, estado: 'Hecha' as const }
      : a,
  )

  return { animal, alertas: alertasAjustadas }
}
