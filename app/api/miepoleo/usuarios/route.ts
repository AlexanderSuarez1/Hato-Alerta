import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { exigirSuperAdmin } from '@/lib/supabase/auth-admin'

export async function POST(request: Request) {
  const auth = await exigirSuperAdmin()
  if (!auth.ok) return auth.response

  let body: {
    fincaId?: unknown
    nombre?: unknown
    email?: unknown
    password?: unknown
    rol?: unknown
  }

  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 })
  }

  const fincaId = typeof body.fincaId === 'string' ? body.fincaId.trim() : ''
  const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const rol = body.rol

  if (!fincaId || !nombre || !email) {
    return NextResponse.json(
      { error: 'Complete todos los campos obligatorios.' },
      { status: 400 },
    )
  }
  if (rol !== 'mayordomo' && rol !== 'propietario') {
    return NextResponse.json({ error: 'Rol inválido.' }, { status: 400 })
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: 'La contraseña debe tener al menos 6 caracteres.' },
      { status: 400 },
    )
  }

  const admin = createAdminClient()

  const { data: finca, error: errorFinca } = await admin
    .from('fincas')
    .select('id')
    .eq('id', fincaId)
    .maybeSingle()

  if (errorFinca || !finca) {
    return NextResponse.json({ error: 'Finca no encontrada.' }, { status: 404 })
  }

  const { data: userData, error: errorUser } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  })

  if (errorUser || !userData.user) {
    const mensaje = errorUser?.message.toLowerCase().includes('already')
      ? 'Ya existe un usuario registrado con ese correo.'
      : 'No se pudo crear el usuario.'
    return NextResponse.json({ error: mensaje }, { status: 400 })
  }

  const userId = userData.user.id

  const { data: perfil, error: errorPerfil } = await admin
    .from('perfiles')
    .insert({
      id: userId,
      nombre,
      rol,
      finca_id: fincaId,
      activo: true,
    })
    .select('id, nombre, rol, activo')
    .single()

  if (errorPerfil || !perfil) {
    await admin.auth.admin.deleteUser(userId)
    return NextResponse.json(
      { error: 'No se pudo crear el perfil del usuario.' },
      { status: 500 },
    )
  }

  return NextResponse.json({ perfil: { ...perfil, email } }, { status: 201 })
}
