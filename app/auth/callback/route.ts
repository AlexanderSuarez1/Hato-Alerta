import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const code = searchParams.get('code')
  const nextParam = searchParams.get('next') ?? '/hoy'
  const nextSeguro =
    nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/hoy'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return NextResponse.redirect(new URL(nextSeguro, request.url))
    }
  }

  return NextResponse.redirect(new URL('/login', request.url))
}
