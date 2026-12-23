'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Milk } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useHato } from '@/lib/store'

export function LoginView() {
  const { listo, usuario, iniciarSesion } = useHato()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (listo && usuario) {
      router.replace(usuario.rol === 'super_admin' ? '/miepoleo' : '/hoy')
    }
  }, [listo, usuario, router])

  async function manejarEnvio(e: FormEvent) {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError('Escriba su correo y contraseña.')
      return
    }
    setError(null)
    setEnviando(true)
    const resultado = await iniciarSesion(email, password)
    setEnviando(false)
    if (!resultado.ok) {
      setError(resultado.error)
      return
    }
    router.replace(resultado.rol === 'super_admin' ? '/miepoleo' : '/hoy')
    router.refresh()
  }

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

      <form onSubmit={manejarEnvio} noValidate className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="email" className="text-lg font-bold">
            Correo electrónico
          </Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="correo@finca.com"
            className="h-14 rounded-2xl text-lg md:text-lg"
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="password" className="text-lg font-bold">
            Contraseña
          </Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Tu contraseña"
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
          disabled={enviando}
          className="h-16 rounded-2xl text-xl font-bold"
        >
          {enviando ? 'Entrando…' : 'Iniciar sesión'}
        </Button>
      </form>
    </main>
  )
}
