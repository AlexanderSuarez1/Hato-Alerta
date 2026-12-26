'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { CalendarCheck, ClipboardList, LogOut, ShieldAlert } from 'lucide-react'
import { VacaIcon } from '@/components/icons/vaca-icon'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { sincronizarSuscripcionPush } from '@/lib/push-client'
import { useHato } from '@/lib/store'
import type { Rol } from '@/lib/types'
import { InstallButton, OnlineBadge } from '@/components/online-badge'

const ETIQUETA_ROL: Record<Rol, string> = {
  super_admin: 'Admin',
  propietario: 'Propietario',
  mayordomo: 'Mayordomo',
}

const PESTANAS = [
  { href: '/hoy', texto: 'Hoy', icono: CalendarCheck },
  { href: '/hato', texto: 'Hato', icono: VacaIcon },
  { href: '/reporte', texto: 'Reporte', icono: ClipboardList },
]

export function AppShell({ children }: { children: ReactNode }) {
  const { listo, usuario, salir } = useHato()
  const router = useRouter()
  const ruta = usePathname()
  const [rutaPendiente, setRutaPendiente] = useState<string | null>(null)

  useEffect(() => {
    setRutaPendiente(null)
  }, [ruta])

  useEffect(() => {
    if (listo && !usuario) router.replace('/login')
  }, [listo, usuario, router])

  useEffect(() => {
    if (
      !usuario ||
      !usuario.fincaActiva ||
      (usuario.rol !== 'propietario' && usuario.rol !== 'mayordomo')
    ) {
      return
    }
    void sincronizarSuscripcionPush(usuario.id)
  }, [usuario?.id, usuario?.rol, usuario?.fincaActiva])

  if (!listo || !usuario) {
    return (
      <main className="flex min-h-dvh items-center justify-center">
        <p className="text-lg text-muted-foreground">Cargando…</p>
      </main>
    )
  }

  const rolTexto = ETIQUETA_ROL[usuario.rol]

  if (usuario.rol !== 'super_admin' && !usuario.fincaActiva) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-6 px-6 py-10">
        <span className="flex size-16 items-center justify-center rounded-2xl bg-destructive/15 text-destructive">
          <ShieldAlert className="size-9" aria-hidden />
        </span>
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-3xl font-extrabold">Cuenta suspendida</h1>
          <p className="text-lg text-muted-foreground">
            La finca {usuario.fincaNombre ?? ''} se encuentra suspendida en este momento. Contacta al administrador para reactivar el servicio.
          </p>
        </div>
        <Button
          onClick={async () => {
            await salir()
            router.replace('/login')
            router.refresh()
          }}
          className="h-14 gap-2 rounded-2xl text-lg font-bold"
        >
          <LogOut className="size-5" aria-hidden />
          Cerrar sesión
        </Button>
      </main>
    )
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col print:max-w-none">
      <header className="sticky top-0 z-20 bg-primary px-4 pt-3 pb-3 text-primary-foreground print:hidden">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-heading text-2xl font-bold tracking-tight">
            HatoAlerta
          </h1>
          <div className="flex items-center gap-1">
            <InstallButton />
            <button
              type="button"
              onClick={async () => {
                await salir()
                router.replace('/login')
                router.refresh()
              }}
              className="flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold hover:bg-primary-foreground/15"
              aria-label={`Salir de la sesión de ${rolTexto}`}
            >
              {rolTexto}
              <LogOut className="size-4" aria-hidden />
            </button>
          </div>
        </div>
        {usuario.rol !== 'super_admin' && <OnlineBadge />}
      </header>

      <main className="flex-1 px-4 pt-5 pb-28 print:p-0 print:pb-0">{children}</main>

      <nav
        aria-label="Navegación principal"
        className="fixed inset-x-0 bottom-0 z-20 border-t bg-card print:hidden"
      >
        <ul className="mx-auto flex max-w-lg">
          {PESTANAS.map(({ href, texto, icono: Icono }) => {
            const rutaActual = rutaPendiente ?? ruta
            const activa =
              rutaActual === href ||
              rutaActual.startsWith(`${href}/`) ||
              (href === '/hato' && rutaActual === '/vaca')
            return (
              <li key={href} className="flex-1">
                <Link
                  href={href}
                  prefetch={true}
                  onClick={() => {
                    if (ruta !== href) setRutaPendiente(href)
                  }}
                  aria-current={activa ? 'page' : undefined}
                  className={cn(
                    'flex h-16 flex-col items-center justify-center gap-1 text-sm font-bold',
                    activa
                      ? 'text-primary'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icono
                    className={cn('size-6', activa && 'stroke-[2.5]')}
                    aria-hidden
                  />
                  {texto}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}
