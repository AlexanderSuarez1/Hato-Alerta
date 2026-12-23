import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { exigirSuperAdmin } from '@/lib/supabase/auth-admin'

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await exigirSuperAdmin()
  if (!auth.ok) return auth.response

  const { id } = await context.params
  if (!id) {
    return NextResponse.json({ error: 'ID de usuario inválido.' }, { status: 400 })
  }

  let body: {
    modo?: unknown
    password?: unknown
  }

  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 })
  }

  const modo = body.modo
  if (modo !== 'correo' && modo !== 'manual') {
    return NextResponse.json({ error: 'Modo inválido.' }, { status: 400 })
  }

  try {
    const admin = createAdminClient()

    if (modo === 'manual') {
      const password = typeof body.password === 'string' ? body.password : ''
      if (password.length < 6) {
        return NextResponse.json(
          { error: 'La contraseña debe tener al menos 6 caracteres.' },
          { status: 400 },
        )
      }

      const { error } = await admin.auth.admin.updateUserById(id, { password })
      if (error) {
        return NextResponse.json(
          { error: 'No se pudo actualizar la contraseña.' },
          { status: 500 },
        )
      }

      return NextResponse.json({ ok: true, mensaje: 'Contraseña actualizada.' })
    }

    const { data: userData, error: errorUser } = await admin.auth.admin.getUserById(id)
    const email = userData?.user?.email
    if (errorUser || !email) {
      return NextResponse.json(
        { error: 'No se encontró el correo del usuario.' },
        { status: 404 },
      )
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!url || !anonKey) {
      return NextResponse.json(
        { error: 'Falta configurar Supabase en el servidor.' },
        { status: 500 },
      )
    }

    const origin = new URL(request.url).origin
    const publicClient = createSupabaseClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { error: errorReset } = await publicClient.auth.resetPasswordForEmail(
      email,
      { redirectTo: `${origin}/auth/callback?next=/nueva-clave` },
    )

    if (errorReset) {
      return NextResponse.json(
        { error: 'No se pudo enviar el correo de recuperación.' },
        { status: 500 },
      )
    }

    return NextResponse.json({ ok: true, mensaje: 'Correo de recuperación enviado.' })
  } catch {
    return NextResponse.json(
      { error: 'No se pudo completar la recuperación.' },
      { status: 500 },
    )
  }
}
