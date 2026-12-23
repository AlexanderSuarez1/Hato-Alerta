import { redirect } from 'next/navigation'
import { AdminView } from '@/components/admin-view'
import { obtenerSuperAdmin } from '@/lib/supabase/auth-admin'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  const admin = await obtenerSuperAdmin()

  if (!admin) {
    if (
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ) {
      const supabase = await createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      redirect(user ? '/hoy' : '/login')
    }
    redirect('/login')
  }

  return <AdminView adminNombre={admin.nombre} />
}
