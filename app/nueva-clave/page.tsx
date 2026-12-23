'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Milk } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createClient } from '@/lib/supabase/client'

export default function NuevaClavePage() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function manejarEnvio(e: FormEvent) {
    e.preventDefault()
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.')
      return
    }
    if (password !== confirmacion) {
      setError('Las contraseñas no coinciden.')
      return
    }

    setError(null)
    setGuardando(true)
    const supabase = createClient()
    const { error: errorUpdate } = await supabase.auth.updateUser({ password })
    setGuardando(false)

    if (errorUpdate) {
      setError('No se pudo actualizar la contraseña. Solicita un nuevo enlace.')
      return
    }

    toast.success('Contraseña actualizada')
    router.replace('/hoy')
    router.refresh()
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-10 px-6 py-10">
      <div className="flex flex-col items-start gap-4">
        <span className="flex size-16 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <Milk className="size-9" aria-hidden />
        </span>
        <div>
          <h1 className="font-heading text-4xl font-extrabold tracking-tight text-balance">
            Nueva contraseña
          </h1>
          <p className="mt-2 text-lg text-pretty text-muted-foreground">
            Elige una nueva contraseña para entrar a HatoAlerta.
          </p>
        </div>
      </div>

      <form onSubmit={manejarEnvio} noValidate className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="password" className="text-lg font-bold">
            Nueva contraseña
          </Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mínimo 6 caracteres"
            className="h-14 rounded-2xl text-lg md:text-lg"
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="confirmacion" className="text-lg font-bold">
            Confirmar contraseña
          </Label>
          <Input
            id="confirmacion"
            type="password"
            autoComplete="new-password"
            value={confirmacion}
            onChange={(e) => setConfirmacion(e.target.value)}
            placeholder="Repite la contraseña"
            className="h-14 rounded-2xl text-lg md:text-lg"
          />
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-2xl border-2 border-destructive/50 bg-destructive/10 p-4 text-base font-semibold text-destructive"
          >
            {error}
          </p>
        )}

        <Button
          type="submit"
          disabled={guardando}
          className="h-16 rounded-2xl text-xl font-bold"
        >
          {guardando ? 'Guardando…' : 'Guardar contraseña'}
        </Button>
      </form>
    </main>
  )
}
