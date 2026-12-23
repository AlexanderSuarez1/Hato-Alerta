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

export async function proxy(request: NextRequest) {
  const ruta = request.nextUrl.pathname
  const esProtegida =
    ruta === '/hoy' ||
    ruta === '/hato' ||
    ruta.startsWith('/hato/') ||
    ruta === '/reporte'

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    if (ruta === '/' || esProtegida) {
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

  if (!user && (ruta === '/' || esProtegida)) {
    return redirigirConCookies('/login', request, response)
  }

  if (user && (ruta === '/' || ruta === '/login')) {
    return redirigirConCookies('/hoy', request, response)
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
