import { NextResponse } from 'next/server'
import { despacharAlertasDiarias } from '@/lib/push-server'
import { exigirSuperAdmin } from '@/lib/supabase/auth-admin'

export const runtime = 'nodejs'

export async function POST() {
  const auth = await exigirSuperAdmin()
  if (!auth.ok) return auth.response

  try {
    const resumen = await despacharAlertasDiarias()
    return NextResponse.json({ ok: true, ...resumen })
  } catch {
    return NextResponse.json(
      { error: 'No se pudieron despachar las alertas diarias.' },
      { status: 500 },
    )
  }
}
