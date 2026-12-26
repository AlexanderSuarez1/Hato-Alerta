import { NextResponse } from 'next/server'
import { despacharAlertasDiarias } from '@/lib/push-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  const auth = request.headers.get('authorization')

  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 })
  }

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
