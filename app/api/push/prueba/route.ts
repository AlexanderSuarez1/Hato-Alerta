import { NextResponse } from 'next/server'
import { enviarNotificacionPush } from '@/lib/push-server'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'

export async function POST() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 })
  }

  const { data: subs, error } = await supabase
    .from('suscripciones_push')
    .select('id, finca_id, endpoint, p256dh, auth')
    .eq('usuario_id', user.id)
    .eq('activa', true)

  if (error) {
    return NextResponse.json(
      { error: 'No se pudieron consultar tus suscripciones.' },
      { status: 500 },
    )
  }

  if (!subs?.length) {
    return NextResponse.json(
      { error: 'No hay dispositivos suscritos en esta cuenta.' },
      { status: 400 },
    )
  }

  let enviados = 0
  const idsExpirados: string[] = []

  for (const sub of subs) {
    const res = await enviarNotificacionPush(sub, {
      title: 'HatoAlerta · Aviso de prueba',
      body: 'Las notificaciones de tu hato están activas en este dispositivo.',
      url: '/hoy',
    })
    if (res.ok) {
      enviados += 1
    } else {
      if (res.diagnostico) {
        console.error('[push/prueba] Fallo al enviar notificación:', res.diagnostico)
      }
      if (res.expirada) idsExpirados.push(sub.id)
    }
  }

  if (idsExpirados.length > 0) {
    await supabase.from('suscripciones_push').delete().in('id', idsExpirados)
  }

  if (enviados === 0) {
    return NextResponse.json(
      { error: 'No se pudo entregar el aviso de prueba. Verifica la configuración VAPID.' },
      { status: 500 },
    )
  }

  return NextResponse.json({ ok: true, enviados, limpiados: idsExpirados.length })
}
