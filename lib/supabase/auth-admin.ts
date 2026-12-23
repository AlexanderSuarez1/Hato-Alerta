import { NextResponse } from 'next/server'
import { createClient } from './server'

export interface SuperAdminSesion {
  id: string
  nombre: string
}

export async function obtenerSuperAdmin(): Promise<SuperAdminSesion | null> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return null
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  const { data: perfil, error } = await supabase
    .from('perfiles')
    .select('id, nombre, rol, activo')
    .eq('id', user.id)
    .maybeSingle()

  if (error || !perfil || perfil.rol !== 'super_admin' || !perfil.activo) {
    return null
  }

  return { id: perfil.id, nombre: perfil.nombre }
}

export async function exigirSuperAdmin(): Promise<
  { ok: true; admin: SuperAdminSesion } | { ok: false; response: NextResponse }
> {
  const admin = await obtenerSuperAdmin()
  if (!admin) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Acceso denegado.' }, { status: 403 }),
    }
  }
  return { ok: true, admin }
}
