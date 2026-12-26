import { NextResponse } from 'next/server'
import { enviarNotificacionPush } from '@/lib/push-server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 })
  }

  const { data: perfil, error: errorPerfil } = await supabase
    .from('perfiles')
    .select('id, nombre, rol, finca_id, activo')
    .eq('id', user.id)
    .maybeSingle()

  if (
    errorPerfil ||
    !perfil ||
    !perfil.activo ||
    !perfil.finca_id ||
    perfil.rol !== 'mayordomo'
  ) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 403 })
  }

  let body: { resumen?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 })
  }

  const resumen = typeof body.resumen === 'string' ? body.resumen.trim() : ''
  if (!resumen) {
    return NextResponse.json({ error: 'Resumen requerido.' }, { status: 400 })
  }
  if (resumen.length > 200) {
    return NextResponse.json(
      { error: 'El resumen supera el límite permitido.' },
      { status: 400 },
    )
  }

  if (
    !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
    !process.env.VAPID_PRIVATE_KEY
  ) {
    return NextResponse.json({ ok: true, enviados: 0 })
  }

  try {
    const admin = createAdminClient()
    const { data: propietarios } = await admin
      .from('perfiles')
      .select('id')
      .eq('finca_id', perfil.finca_id)
      .eq('rol', 'propietario')
      .eq('activo', true)

    const idsPropietarios = (propietarios ?? []).map((p) => p.id as string)
    if (idsPropietarios.length === 0) {
      return NextResponse.json({ ok: true, enviados: 0 })
    }

    const { data: subs } = await admin
      .from('suscripciones_push')
      .select('id, endpoint, p256dh, auth')
      .eq('finca_id', perfil.finca_id)
      .eq('activa', true)
      .in('usuario_id', idsPropietarios)

    if (!subs?.length) {
      return NextResponse.json({ ok: true, enviados: 0 })
    }

    let enviados = 0
    const idsExpirados: string[] = []

    for (const sub of subs) {
      const resultado = await enviarNotificacionPush(sub, {
        title: 'HatoAlerta · Por confirmar',
        body: `${perfil.nombre}: ${resumen}`,
        url: '/hoy',
      })
      if (resultado.ok) enviados += 1
      else if (resultado.expirada) idsExpirados.push(sub.id as string)
    }

    if (idsExpirados.length > 0) {
      await admin.from('suscripciones_push').delete().in('id', idsExpirados)
    }

    return NextResponse.json({ ok: true, enviados })
  } catch {
    return NextResponse.json({ ok: true, enviados: 0 })
  }
}
