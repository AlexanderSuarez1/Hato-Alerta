'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw, WifiOff } from 'lucide-react'
import { useHato } from '@/lib/store'
import { cn } from '@/lib/utils'

export function OnlineBadge() {
  const { enLinea, pendientes, sincronizando, sincronizarAhora } = useHato()
  const activo = !enLinea || pendientes > 0 || sincronizando

  if (!activo) return null

  if (!enLinea) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <p
          role="status"
          className="inline-flex items-center gap-1.5 rounded-full bg-warning px-3 py-1 text-xs font-bold text-warning-foreground"
        >
          <WifiOff className="size-3.5" aria-hidden />
          Sin conexión
        </p>
        {pendientes > 0 && (
          <p className="inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/15 px-3 py-1 text-xs font-semibold">
            {pendientes} {pendientes === 1 ? 'pendiente' : 'pendientes'}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={sincronizando}
        onClick={() => void sincronizarAhora()}
        className="inline-flex items-center gap-1.5 rounded-full bg-warning px-3 py-1 text-xs font-bold text-warning-foreground transition-opacity disabled:opacity-80"
      >
        <RefreshCw
          className={cn('size-3.5', sincronizando && 'animate-spin')}
          aria-hidden
        />
        {sincronizando
          ? 'Sincronizando…'
          : `${pendientes} ${pendientes === 1 ? 'pendiente' : 'pendientes'} · Tocar para enviar`}
      </button>
    </div>
  )
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function InstallButton() {
  const [evento, setEvento] = useState<BeforeInstallPromptEvent | null>(null)
  const [instalada, setInstalada] = useState(false)
  const promptRef = useRef<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    const modoStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    if (modoStandalone) {
      setInstalada(true)
      return
    }

    function manejarPrompt(e: Event) {
      e.preventDefault()
      const typed = e as BeforeInstallPromptEvent
      promptRef.current = typed
      setEvento(typed)
    }

    function manejarInstalada() {
      setInstalada(true)
      promptRef.current = null
      setEvento(null)
    }

    window.addEventListener('beforeinstallprompt', manejarPrompt)
    window.addEventListener('appinstalled', manejarInstalada)
    return () => {
      window.removeEventListener('beforeinstallprompt', manejarPrompt)
      window.removeEventListener('appinstalled', manejarInstalada)
    }
  }, [])

  const instalar = useCallback(async () => {
    const actual = promptRef.current
    if (!actual) return
    await actual.prompt()
    const { outcome } = await actual.userChoice
    if (outcome === 'accepted') {
      promptRef.current = null
      setEvento(null)
    }
  }, [])

  if (instalada || !evento) return null

  return (
    <button
      type="button"
      onClick={() => void instalar()}
      className="flex h-9 items-center rounded-lg bg-primary-foreground/15 px-2.5 text-xs font-bold hover:bg-primary-foreground/25"
    >
      Instalar app
    </button>
  )
}
