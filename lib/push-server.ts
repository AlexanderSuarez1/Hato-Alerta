import { sendNotification, setVapidDetails } from 'web-push'
import { nivelAlerta, ordenarAlertas } from './rules'
import { createAdminClient } from './supabase/admin'
import type { Alerta, Fecha } from './types'

export interface SuscripcionPushRow {
  id: string
  finca_id: string
  endpoint: string
  p256dh: string
  auth: string
}

export interface PayloadPush {
  title: string
  body: string
  url: string
}

export interface ResumenDespacho {
  fincasNotificadas: number
  enviosExitosos: number
  suscripcionesLimpiadas: number
}

const formatoFechaBogota = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function fechaHoyBogota(): Fecha {
  return formatoFechaBogota.format(new Date())
}

function configurarVapid(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? ''
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? ''
  const subject =
    process.env.VAPID_SUBJECT?.trim() || 'mailto:soporte@hatoalerta.com'

  if (!publicKey) {
    console.error('[push] Falta NEXT_PUBLIC_VAPID_PUBLIC_KEY')
    return false
  }
  if (!privateKey) {
    console.error('[push] Falta VAPID_PRIVATE_KEY')
    return false
  }
  if (!subject.startsWith('mailto:') && !subject.startsWith('https://')) {
    console.error('[push] VAPID_SUBJECT debe iniciar con mailto: o https://')
    return false
  }

  try {
    setVapidDetails(subject, publicKey, privateKey)
    return true
  } catch (err) {
    console.error('[push] Error configurando VAPID:', {
      message: err instanceof Error ? err.message : String(err),
    })
    return false
  }
}

function obtenerHostname(endpoint: string): string {
  try {
    return new URL(endpoint).hostname
  } catch {
    return 'invalido'
  }
}

export interface ErrorPushDiagnostico {
  statusCode: number
  message: string
  body: string | null
  hostname: string
}

export async function enviarNotificacionPush(
  suscripcion: Pick<SuscripcionPushRow, 'endpoint' | 'p256dh' | 'auth'>,
  payload: PayloadPush,
): Promise<
  | { ok: true }
  | { ok: false; expirada: boolean; diagnostico?: ErrorPushDiagnostico }
> {
  if (!configurarVapid()) {
    return { ok: false, expirada: false }
  }

  try {
    await sendNotification(
      {
        endpoint: suscripcion.endpoint,
        keys: {
          p256dh: suscripcion.p256dh,
          auth: suscripcion.auth,
        },
      },
      JSON.stringify(payload),
    )
    return { ok: true }
  } catch (err) {
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err
        ? Number((err as { statusCode: unknown }).statusCode)
        : 0
    const body =
      typeof err === 'object' && err !== null && 'body' in err
        ? String((err as { body: unknown }).body ?? '')
        : null
    const message = err instanceof Error ? err.message : String(err)
    return {
      ok: false,
      expirada: statusCode === 404 || statusCode === 410,
      diagnostico: {
        statusCode,
        message,
        body,
        hostname: obtenerHostname(suscripcion.endpoint),
      },
    }
  }
}

export async function despacharAlertasDiarias(): Promise<ResumenDespacho> {
  if (!configurarVapid()) {
    throw new Error('Faltan claves VAPID para enviar notificaciones push.')
  }

  const hoy = fechaHoyBogota()
  const admin = createAdminClient()

  const [resFincas, resAnimales, resAlertas, resSubs] = await Promise.all([
    admin.from('fincas').select('id, nombre').eq('activa', true),
    admin.from('animales').select('id, finca_id, numero').eq('activa', true),
    admin
      .from('alertas')
      .select('id, finca_id, animal_id, tipo, fecha, estado')
      .eq('estado', 'Pendiente'),
    admin
      .from('suscripciones_push')
      .select('id, finca_id, endpoint, p256dh, auth')
      .eq('activa', true),
  ])

  if (resFincas.error || resAnimales.error || resAlertas.error || resSubs.error) {
    throw new Error('No se pudieron consultar los datos para despachar alertas.')
  }

  const animalesPorId = new Map<string, { finca_id: string; numero: string }>()
  for (const animal of resAnimales.data as {
    id: string
    finca_id: string
    numero: string
  }[]) {
    animalesPorId.set(animal.id, {
      finca_id: animal.finca_id,
      numero: animal.numero,
    })
  }

  const alertasPorFinca = new Map<string, (Alerta & { fincaId: string })[]>()
  for (const row of resAlertas.data as {
    id: string
    finca_id: string
    animal_id: string
    tipo: Alerta['tipo']
    fecha: string
    estado: Alerta['estado']
  }[]) {
    const animal = animalesPorId.get(row.animal_id)
    if (!animal || animal.finca_id !== row.finca_id) continue
    const alerta: Alerta & { fincaId: string } = {
      id: row.id,
      fincaId: row.finca_id,
      animalId: row.animal_id,
      tipo: row.tipo,
      fecha: row.fecha,
      estado: row.estado,
    }
    const nivel = nivelAlerta(alerta, hoy)
    if (nivel !== 'vencida' && nivel !== 'proxima') continue
    const lista = alertasPorFinca.get(row.finca_id) ?? []
    lista.push(alerta)
    alertasPorFinca.set(row.finca_id, lista)
  }

  const subsPorFinca = new Map<string, SuscripcionPushRow[]>()
  for (const sub of resSubs.data as SuscripcionPushRow[]) {
    const lista = subsPorFinca.get(sub.finca_id) ?? []
    lista.push(sub)
    subsPorFinca.set(sub.finca_id, lista)
  }

  let fincasNotificadas = 0
  let enviosExitosos = 0
  const idsExpirados: string[] = []

  for (const finca of resFincas.data as { id: string; nombre: string }[]) {
    const alertasFinca = alertasPorFinca.get(finca.id)
    const subsFinca = subsPorFinca.get(finca.id)
    if (!alertasFinca?.length || !subsFinca?.length) continue

    const ordenadas = ordenarAlertas(alertasFinca)
    const vencidas = ordenadas.filter((a) => nivelAlerta(a, hoy) === 'vencida').length
    const proximas = ordenadas.filter((a) => nivelAlerta(a, hoy) === 'proxima').length

    const partes: string[] = []
    if (vencidas > 0) {
      partes.push(`${vencidas} ${vencidas === 1 ? 'vencida' : 'vencidas'}`)
    }
    if (proximas > 0) {
      partes.push(`${proximas} ${proximas === 1 ? 'próxima' : 'próximas'}`)
    }

    const primera = ordenadas[0]
    const numeroEjemplo = animalesPorId.get(primera.animalId)?.numero
    const ejemplo = numeroEjemplo ? `. Ej: #${numeroEjemplo} (${primera.tipo})` : ''

    const payload: PayloadPush = {
      title: `HatoAlerta · ${finca.nombre}`,
      body: `${partes.join(' · ')}${ejemplo}`,
      url: '/hoy',
    }

    let envioFinca = false
    for (const sub of subsFinca) {
      const resultado = await enviarNotificacionPush(sub, payload)
      if (resultado.ok) {
        enviosExitosos += 1
        envioFinca = true
      } else if (resultado.expirada) {
        idsExpirados.push(sub.id)
      }
    }

    if (envioFinca) fincasNotificadas += 1
  }

  if (idsExpirados.length > 0) {
    await admin.from('suscripciones_push').delete().in('id', idsExpirados)
  }

  return {
    fincasNotificadas,
    enviosExitosos,
    suscripcionesLimpiadas: idsExpirados.length,
  }
}
