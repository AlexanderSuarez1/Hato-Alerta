import type { Fecha } from './types'

const MS_DIA = 24 * 60 * 60 * 1000

function aUTC(fecha: Fecha): number {
  const [a, m, d] = fecha.split('-').map(Number)
  return Date.UTC(a, m - 1, d)
}

function deUTC(ms: number): Fecha {
  const f = new Date(ms)
  const a = f.getUTCFullYear()
  const m = String(f.getUTCMonth() + 1).padStart(2, '0')
  const d = String(f.getUTCDate()).padStart(2, '0')
  return `${a}-${m}-${d}`
}

export function hoy(): Fecha {
  const f = new Date()
  const a = f.getFullYear()
  const m = String(f.getMonth() + 1).padStart(2, '0')
  const d = String(f.getDate()).padStart(2, '0')
  return `${a}-${m}-${d}`
}

export function sumarDias(fecha: Fecha, dias: number): Fecha {
  return deUTC(aUTC(fecha) + dias * MS_DIA)
}

// Diferencia en días (b - a)
export function diasEntre(a: Fecha, b: Fecha): number {
  return Math.round((aUTC(b) - aUTC(a)) / MS_DIA)
}

const formato = new Intl.DateTimeFormat('es', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

export function formatearFecha(fecha: Fecha): string {
  return formato.format(new Date(aUTC(fecha))).replace('.', '')
}
