import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { exigirSuperAdmin } from '@/lib/supabase/auth-admin'

interface FincaRow {
  id: string
  nombre: string
  propietario_id: string
  plan: string
  limite_animales: number
  activa: boolean
  created_at: string
}

interface PerfilRow {
  id: string
  nombre: string
  rol: string
  finca_id: string | null
  activo: boolean
}

async function mapearEmails(admin: ReturnType<typeof createAdminClient>) {
  const emails = new Map<string, string>()
  const perPage = 1000
  let page = 1

  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage })
    if (error) return { emails, error }
    for (const user of data.users) {
      if (user.email) emails.set(user.id, user.email)
    }
    if (data.users.length < perPage) break
    page += 1
  }

  return { emails, error: null }
}

export async function GET() {
  const auth = await exigirSuperAdmin()
  if (!auth.ok) return auth.response

  try {
    const admin = createAdminClient()

    const [resFincas, resPerfiles, resAnimales, resEmails] = await Promise.all([
      admin
        .from('fincas')
        .select('id, nombre, propietario_id, plan, limite_animales, activa, created_at')
        .order('created_at', { ascending: false }),
      admin.from('perfiles').select('id, nombre, rol, finca_id, activo'),
      admin.from('animales').select('finca_id').eq('activa', true),
      mapearEmails(admin),
    ])

    if (
      resFincas.error ||
      resPerfiles.error ||
      resAnimales.error ||
      resEmails.error
    ) {
      return NextResponse.json(
        { error: 'No se pudieron consultar las fincas.' },
        { status: 500 },
      )
    }

    const conteos = new Map<string, number>()
    for (const fila of resAnimales.data as { finca_id: string }[]) {
      conteos.set(fila.finca_id, (conteos.get(fila.finca_id) ?? 0) + 1)
    }

    const perfilesPorFinca = new Map<
      string,
      (Omit<PerfilRow, 'finca_id'> & { email: string | null })[]
    >()
    for (const perfil of resPerfiles.data as PerfilRow[]) {
      if (!perfil.finca_id) continue
      const lista = perfilesPorFinca.get(perfil.finca_id) ?? []
      lista.push({
        id: perfil.id,
        nombre: perfil.nombre,
        rol: perfil.rol,
        activo: perfil.activo,
        email: resEmails.emails.get(perfil.id) ?? null,
      })
      perfilesPorFinca.set(perfil.finca_id, lista)
    }

    const fincas = (resFincas.data as FincaRow[]).map((finca) => ({
      ...finca,
      animales_count: conteos.get(finca.id) ?? 0,
      perfiles: perfilesPorFinca.get(finca.id) ?? [],
    }))

    return NextResponse.json({ fincas })
  } catch {
    return NextResponse.json(
      { error: 'No se pudieron consultar las fincas.' },
      { status: 500 },
    )
  }
}

export async function POST(request: Request) {
  const auth = await exigirSuperAdmin()
  if (!auth.ok) return auth.response

  let body: {
    nombreFinca?: unknown
    nombrePropietario?: unknown
    email?: unknown
    password?: unknown
    plan?: unknown
    limiteAnimales?: unknown
  }

  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 })
  }

  const nombreFinca = typeof body.nombreFinca === 'string' ? body.nombreFinca.trim() : ''
  const nombrePropietario =
    typeof body.nombrePropietario === 'string' ? body.nombrePropietario.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const plan = typeof body.plan === 'string' ? body.plan.trim() : ''
  const limiteAnimales = Number(body.limiteAnimales)

  if (!nombreFinca || !nombrePropietario || !email || !plan) {
    return NextResponse.json(
      { error: 'Complete todos los campos obligatorios.' },
      { status: 400 },
    )
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: 'La contraseña debe tener al menos 6 caracteres.' },
      { status: 400 },
    )
  }
  if (!Number.isInteger(limiteAnimales) || limiteAnimales < 1) {
    return NextResponse.json(
      { error: 'El límite de animales debe ser un entero mayor o igual a 1.' },
      { status: 400 },
    )
  }

  try {
    const admin = createAdminClient()

    const { data: userData, error: errorUser } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    })

    if (errorUser || !userData.user) {
      const mensaje = errorUser?.message.toLowerCase().includes('already')
        ? 'Ya existe un usuario registrado con ese correo.'
        : 'No se pudo crear el usuario propietario.'
      return NextResponse.json({ error: mensaje }, { status: 400 })
    }

    const userId = userData.user.id

    const { data: finca, error: errorFinca } = await admin
      .from('fincas')
      .insert({
        nombre: nombreFinca,
        propietario_id: userId,
        plan,
        limite_animales: limiteAnimales,
        activa: true,
      })
      .select('id, nombre, propietario_id, plan, limite_animales, activa, created_at')
      .single()

    if (errorFinca || !finca) {
      await admin.auth.admin.deleteUser(userId)
      return NextResponse.json(
        { error: 'No se pudo crear la finca.' },
        { status: 500 },
      )
    }

    const { data: perfil, error: errorPerfil } = await admin
      .from('perfiles')
      .insert({
        id: userId,
        nombre: nombrePropietario,
        rol: 'propietario',
        finca_id: finca.id,
        activo: true,
      })
      .select('id, nombre, rol, activo')
      .single()

    if (errorPerfil || !perfil) {
      await admin.from('fincas').delete().eq('id', finca.id)
      await admin.auth.admin.deleteUser(userId)
      return NextResponse.json(
        { error: 'No se pudo crear el perfil del propietario.' },
        { status: 500 },
      )
    }

    return NextResponse.json(
      {
        finca: {
          ...finca,
          animales_count: 0,
          perfiles: [{ ...perfil, email }],
        },
      },
      { status: 201 },
    )
  } catch {
    return NextResponse.json(
      { error: 'No se pudo crear la finca.' },
      { status: 500 },
    )
  }
}
