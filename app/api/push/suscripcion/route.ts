import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

const HOSTS_PUSH_PERMITIDOS = [
  'fcm.googleapis.com',
  'push.services.mozilla.com',
  'push.apple.com',
  'notify.windows.com',
  'push.samsungosp.com',
]

const BASE64URL = /^[A-Za-z0-9_-]+$/

function esEndpointValido(endpoint: string): boolean {
  if (!endpoint || endpoint.length > 1000) return false
  let url: URL
  try {
    url = new URL(endpoint)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port !== '') {
    return false
  }
  const host = url.hostname.toLowerCase()
  return HOSTS_PUSH_PERMITIDOS.some(
    (permitido) => host === permitido || host.endsWith(`.${permitido}`),
  )
}

function esSuscripcionValida(endpoint: string, p256dh: string, auth: string): boolean {
  if (!esEndpointValido(endpoint)) return false
  if (p256dh.length < 40 || p256dh.length > 200 || !BASE64URL.test(p256dh)) {
    return false
  }
  if (auth.length < 16 || auth.length > 64 || !BASE64URL.test(auth)) {
    return false
  }
  return true
}

async function obtenerUsuarioOperativo() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  const { data: perfil, error } = await supabase
    .from('perfiles')
    .select('id, rol, finca_id, activo')
    .eq('id', user.id)
    .maybeSingle()

  if (
    error ||
    !perfil ||
    !perfil.activo ||
    !perfil.finca_id ||
    (perfil.rol !== 'propietario' && perfil.rol !== 'mayordomo')
  ) {
    return null
  }

  return perfil
}

export async function POST(request: Request) {
  const perfil = await obtenerUsuarioOperativo()
  if (!perfil) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 })
  }

  let body: {
    endpoint?: unknown
    keys?: { p256dh?: unknown; auth?: unknown }
  }

  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 })
  }

  const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : ''
  const p256dh =
    typeof body.keys?.p256dh === 'string' ? body.keys.p256dh.trim() : ''
  const auth = typeof body.keys?.auth === 'string' ? body.keys.auth.trim() : ''

  if (!esSuscripcionValida(endpoint, p256dh, auth)) {
    return NextResponse.json(
      { error: 'Datos de suscripción inválidos.' },
      { status: 400 },
    )
  }

  try {
    // Admin upsert permite reasignar el mismo endpoint si cambia la cuenta en este dispositivo
    const admin = createAdminClient()
    const { error } = await admin.from('suscripciones_push').upsert(
      {
        usuario_id: perfil.id,
        finca_id: perfil.finca_id,
        endpoint,
        p256dh,
        auth,
        activa: true,
      },
      { onConflict: 'endpoint' },
    )

    if (error) {
      return NextResponse.json(
        { error: 'No se pudo guardar la suscripción.' },
        { status: 500 },
      )
    }

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json(
      { error: 'No se pudo guardar la suscripción.' },
      { status: 500 },
    )
  }
}

export async function DELETE(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 })
  }

  let body: { endpoint?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 })
  }

  const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : ''
  if (!endpoint || endpoint.length > 1000) {
    return NextResponse.json({ error: 'Endpoint requerido.' }, { status: 400 })
  }

  const { error } = await supabase
    .from('suscripciones_push')
    .delete()
    .eq('endpoint', endpoint)
    .eq('usuario_id', user.id)

  if (error) {
    return NextResponse.json(
      { error: 'No se pudo eliminar la suscripción.' },
      { status: 500 },
    )
  }

  return NextResponse.json({ ok: true })
}
