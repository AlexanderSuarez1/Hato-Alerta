'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Milk, Tractor, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useHato } from '@/lib/store'
import type { Rol } from '@/lib/types'

const ROLES: { rol: Rol; ayuda: string; icono: typeof UserRound }[] = [
  { rol: 'Propietario', ayuda: 'Dueño de la finca', icono: UserRound },
  { rol: 'Mayordomo', ayuda: 'Encargado del hato', icono: Tractor },
]

export function LoginView() {
  const { listo, usuario, entrar } = useHato()
  const router = useRouter()

  useEffect(() => {
    if (listo && usuario) router.replace('/hoy')
  }, [listo, usuario, router])

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-10 px-6 py-10">
      <div className="flex flex-col items-start gap-4">
        <span className="flex size-16 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <Milk className="size-9" aria-hidden />
        </span>
        <div>
          <h1 className="font-heading text-5xl font-extrabold tracking-tight text-balance">
            HatoAlerta
          </h1>
          <p className="mt-2 text-lg text-pretty text-muted-foreground">
            Avisos de partos, celos y tactos para tu hato lechero.
          </p>
        </div>
      </div>

      <section aria-labelledby="quien" className="flex flex-col gap-4">
        <h2 id="quien" className="text-xl font-bold">
          ¿Quién entra?
        </h2>
        {ROLES.map(({ rol, ayuda, icono: Icono }) => (
          <Button
            key={rol}
            disabled={!listo}
            onClick={() => {
              entrar(rol)
              router.replace('/hoy')
            }}
            variant={rol === 'Propietario' ? 'default' : 'secondary'}
            className="h-20 justify-start gap-4 rounded-2xl px-6 text-left"
          >
            <Icono className="size-8" aria-hidden />
            <span className="flex flex-col">
              <span className="text-xl font-bold">{rol}</span>
              <span className="text-base font-medium opacity-80">{ayuda}</span>
            </span>
          </Button>
        ))}
      </section>
    </main>
  )
}
