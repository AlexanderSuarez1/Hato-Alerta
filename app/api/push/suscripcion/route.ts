import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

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

  if (!endpoint || !p256dh || !auth) {
    return NextResponse.json(
      { error: 'Datos de suscripción incompletos.' },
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
  if (!endpoint) {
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
