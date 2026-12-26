import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

function redirigirConCookies(
  destino: string,
  request: NextRequest,
  base: NextResponse,
) {
  const respuesta = NextResponse.redirect(new URL(destino, request.url))
  base.cookies.getAll().forEach((cookie) => respuesta.cookies.set(cookie))
  return respuesta
}

function tieneCookieSesionSupabase(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((c) => c.name.startsWith('sb-') && c.name.includes('-auth-token'))
}

export async function proxy(request: NextRequest) {
  const ruta = request.nextUrl.pathname
  if (ruta === '/auth/callback') {
    return NextResponse.next({ request })
  }

  const esAdmin = ruta === '/miepoleo' || ruta.startsWith('/miepoleo/')
  const esOperativa =
    ruta === '/hoy' ||
    ruta === '/hato' ||
    ruta.startsWith('/hato/') ||
    ruta === '/vaca' ||
    ruta === '/reporte'
  const esProtegida = esOperativa || ruta === '/nueva-clave' || esAdmin

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    if (esProtegida) {
      return NextResponse.redirect(new URL('/login', request.url))
    }
    return NextResponse.next({ request })
  }

  const tieneCookie = tieneCookieSesionSupabase(request)
  const esPrefetch =
    request.headers.get('next-router-prefetch') === '1' ||
    request.headers.get('purpose') === 'prefetch'
  const esTransicionRsc = request.headers.get('rsc') === '1'

  // Evita llamadas de red a Supabase en prefetches y cambios cliente entre pestañas operativas
  if ((esPrefetch || esTransicionRsc) && esOperativa) {
    if (!tieneCookie) {
      return NextResponse.redirect(new URL('/login', request.url))
    }
    return NextResponse.next({ request })
  }

  if (!tieneCookie && !esAdmin) {
    if (esProtegida) {
      return NextResponse.redirect(new URL('/login', request.url))
    }
    return NextResponse.next({ request })
  }

  let response = NextResponse.next({ request })

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        )
      },
    },
  })

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user && esProtegida) {
    return redirigirConCookies('/login', request, response)
  }

  if (user && (ruta === '/' || ruta === '/login' || esAdmin)) {
    const { data: perfil } = await supabase
      .from('perfiles')
      .select('rol, activo')
      .eq('id', user.id)
      .maybeSingle()

    const esSuperAdmin = perfil?.rol === 'super_admin' && perfil?.activo === true

    if (esAdmin && !esSuperAdmin) {
      return redirigirConCookies('/hoy', request, response)
    }

    if (ruta === '/' || ruta === '/login') {
      return redirigirConCookies(esSuperAdmin ? '/miepoleo' : '/hoy', request, response)
    }
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
