import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { exigirSuperAdmin } from '@/lib/supabase/auth-admin'

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await exigirSuperAdmin()
  if (!auth.ok) return auth.response

  const { id } = await context.params
  if (!id) {
    return NextResponse.json({ error: 'ID de usuario inválido.' }, { status: 400 })
  }

  try {
    const admin = createAdminClient()

    const { data: perfil, error: errorPerfil } = await admin
      .from('perfiles')
      .select('id, rol, finca_id')
      .eq('id', id)
      .maybeSingle()

    if (errorPerfil) {
      return NextResponse.json(
        { error: 'No se pudo consultar el usuario.' },
        { status: 500 },
      )
    }
    if (!perfil) {
      return NextResponse.json({ error: 'Usuario no encontrado.' }, { status: 404 })
    }
    if (perfil.rol === 'super_admin') {
      return NextResponse.json(
        { error: 'No se puede eliminar un administrador.' },
        { status: 400 },
      )
    }

    const { data: fincaPrincipal, error: errorFinca } = await admin
      .from('fincas')
      .select('id')
      .eq('propietario_id', id)
      .maybeSingle()

    if (errorFinca) {
      return NextResponse.json(
        { error: 'No se pudo validar el usuario.' },
        { status: 500 },
      )
    }
    if (fincaPrincipal) {
      return NextResponse.json(
        {
          error:
            'No se puede eliminar al propietario principal. Debe eliminar la finca completa.',
        },
        { status: 400 },
      )
    }

    const { error: errorEliminar } = await admin.auth.admin.deleteUser(id)
    if (errorEliminar) {
      return NextResponse.json(
        { error: 'No se pudo eliminar el usuario.' },
        { status: 500 },
      )
    }

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json(
      { error: 'No se pudo eliminar el usuario.' },
      { status: 500 },
    )
  }
}
