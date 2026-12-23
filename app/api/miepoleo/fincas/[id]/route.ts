import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { exigirSuperAdmin } from '@/lib/supabase/auth-admin'

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await exigirSuperAdmin()
  if (!auth.ok) return auth.response

  const { id } = await context.params
  if (!id) {
    return NextResponse.json({ error: 'ID de finca inválido.' }, { status: 400 })
  }

  let body: {
    plan?: unknown
    limite_animales?: unknown
    activa?: unknown
  }

  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 })
  }

  const cambios: { plan?: string; limite_animales?: number; activa?: boolean } = {}

  if (body.plan !== undefined) {
    if (typeof body.plan !== 'string' || !body.plan.trim()) {
      return NextResponse.json({ error: 'Plan inválido.' }, { status: 400 })
    }
    cambios.plan = body.plan.trim()
  }

  if (body.limite_animales !== undefined) {
    const limite = Number(body.limite_animales)
    if (!Number.isInteger(limite) || limite < 1) {
      return NextResponse.json(
        { error: 'El límite de animales debe ser un entero mayor o igual a 1.' },
        { status: 400 },
      )
    }
    cambios.limite_animales = limite
  }

  if (body.activa !== undefined) {
    if (typeof body.activa !== 'boolean') {
      return NextResponse.json({ error: 'Estado inválido.' }, { status: 400 })
    }
    cambios.activa = body.activa
  }

  if (Object.keys(cambios).length === 0) {
    return NextResponse.json(
      { error: 'No se enviaron cambios válidos.' },
      { status: 400 },
    )
  }

  const admin = createAdminClient()
  const { data: finca, error } = await admin
    .from('fincas')
    .update(cambios)
    .eq('id', id)
    .select('id, nombre, plan, limite_animales, activa, created_at')
    .maybeSingle()

  if (error) {
    return NextResponse.json(
      { error: 'No se pudo actualizar la finca.' },
      { status: 500 },
    )
  }
  if (!finca) {
    return NextResponse.json({ error: 'Finca no encontrada.' }, { status: 404 })
  }

  return NextResponse.json({ finca })
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await exigirSuperAdmin()
  if (!auth.ok) return auth.response

  const { id } = await context.params
  if (!id) {
    return NextResponse.json({ error: 'ID de finca inválido.' }, { status: 400 })
  }

  try {
    const admin = createAdminClient()

    const { data: finca, error: errorFinca } = await admin
      .from('fincas')
      .select('id, propietario_id')
      .eq('id', id)
      .maybeSingle()

    if (errorFinca) {
      return NextResponse.json(
        { error: 'No se pudo consultar la finca.' },
        { status: 500 },
      )
    }
    if (!finca) {
      return NextResponse.json({ error: 'Finca no encontrada.' }, { status: 404 })
    }

    const { data: perfiles, error: errorPerfiles } = await admin
      .from('perfiles')
      .select('id, rol')
      .eq('finca_id', id)

    if (errorPerfiles) {
      return NextResponse.json(
        { error: 'No se pudieron consultar los usuarios de la finca.' },
        { status: 500 },
      )
    }

    const idsAEliminar = new Set<string>()
    for (const perfil of perfiles as { id: string; rol: string }[]) {
      if (perfil.rol !== 'super_admin') idsAEliminar.add(perfil.id)
    }

    const { data: propietarioPerfil } = await admin
      .from('perfiles')
      .select('rol')
      .eq('id', finca.propietario_id)
      .maybeSingle()

    if (propietarioPerfil?.rol !== 'super_admin') {
      idsAEliminar.add(finca.propietario_id)
    }

    const { error: errorEliminarFinca } = await admin
      .from('fincas')
      .delete()
      .eq('id', id)

    if (errorEliminarFinca) {
      return NextResponse.json(
        { error: 'No se pudo eliminar la finca.' },
        { status: 500 },
      )
    }

    for (const userId of idsAEliminar) {
      await admin.auth.admin.deleteUser(userId)
    }

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json(
      { error: 'No se pudo eliminar la finca.' },
      { status: 500 },
    )
  }
}
