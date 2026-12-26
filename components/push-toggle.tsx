'use client'

import { useEffect, useState } from 'react'
import { Bell, BellOff, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useHato } from '@/lib/store'

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replaceAll('-', '+').replaceAll('_', '/')
  const rawData = window.atob(base64)
  const buffer = new ArrayBuffer(rawData.length)
  const output = new Uint8Array(buffer)
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i)
  }
  return output
}

type EstadoPush = 'cargando' | 'no-soportado' | 'bloqueado' | 'inactivo' | 'activo'

export function PushToggle() {
  const { usuario } = useHato()
  const [estado, setEstado] = useState<EstadoPush>('cargando')
  const [procesando, setProcesando] = useState(false)

  useEffect(() => {
    let cancelado = false

    async function revisar() {
      if (
        typeof window === 'undefined' ||
        !('serviceWorker' in navigator) ||
        !('PushManager' in window) ||
        !('Notification' in window)
      ) {
        if (!cancelado) setEstado('no-soportado')
        return
      }

      if (Notification.permission === 'denied') {
        if (!cancelado) setEstado('bloqueado')
        return
      }

      try {
        const reg = await navigator.serviceWorker.ready
        const sub = await reg.pushManager.getSubscription()
        if (!cancelado) setEstado(sub ? 'activo' : 'inactivo')
      } catch {
        if (!cancelado) setEstado('no-soportado')
      }
    }

    void revisar()
    return () => {
      cancelado = true
    }
  }, [])

  if (
    !usuario ||
    (usuario.rol !== 'propietario' && usuario.rol !== 'mayordomo') ||
    estado === 'cargando'
  ) {
    return null
  }

  async function activar() {
    if (procesando) return
    const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
    if (!vapidPublicKey) {
      toast.error('Falta configurar la clave pública de notificaciones.')
      return
    }

    setProcesando(true)
    try {
      const permiso = await Notification.requestPermission()
      if (permiso !== 'granted') {
        setEstado(permiso === 'denied' ? 'bloqueado' : 'inactivo')
        toast.error('Permiso de notificaciones no concedido.')
        return
      }

      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      })

      const res = await fetch('/api/push/suscripcion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sub.toJSON()),
      })

      if (!res.ok) {
        await sub.unsubscribe()
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        toast.error(data.error ?? 'No se pudieron activar los avisos.')
        return
      }

      setEstado('activo')
      toast.success('Avisos activados en este dispositivo')
    } catch {
      toast.error('No se pudieron activar los avisos en este dispositivo.')
    } finally {
      setProcesando(false)
    }
  }

  async function desactivar() {
    if (procesando) return
    setProcesando(true)
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        await fetch('/api/push/suscripcion', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        })
        await sub.unsubscribe()
      }
      setEstado('inactivo')
      toast.success('Avisos desactivados en este dispositivo')
    } catch {
      toast.error('No se pudieron desactivar los avisos.')
    } finally {
      setProcesando(false)
    }
  }

  async function enviarPrueba() {
    if (procesando) return
    setProcesando(true)
    try {
      const res = await fetch('/api/push/prueba', { method: 'POST' })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        toast.error(data.error ?? 'No se pudo enviar el aviso de prueba.')
        return
      }
      toast.success('Aviso de prueba enviado')
    } catch {
      toast.error('Error de conexión al enviar la prueba.')
    } finally {
      setProcesando(false)
    }
  }

  if (estado === 'no-soportado') {
    return (
      <p className="rounded-xl border border-dashed px-3 py-2 text-xs text-muted-foreground">
        Las notificaciones no están disponibles en este navegador. En iPhone, instala la app en pantalla de inicio para activarlas.
      </p>
    )
  }

  if (estado === 'bloqueado') {
    return (
      <p className="rounded-xl border border-dashed px-3 py-2 text-xs text-muted-foreground">
        Las notificaciones están bloqueadas. Actívalas desde los ajustes del navegador.
      </p>
    )
  }

  if (estado === 'activo') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-card px-3 py-2.5">
        <span className="flex items-center gap-2 text-sm font-semibold text-primary">
          <Bell className="size-4" aria-hidden />
          Avisos activos
        </span>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={procesando}
            onClick={() => void enviarPrueba()}
            className="h-9 gap-1.5 rounded-xl px-3 text-xs font-bold"
          >
            <Send className="size-3.5" aria-hidden />
            Enviar prueba
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={procesando}
            onClick={() => void desactivar()}
            className="h-9 gap-1.5 rounded-xl px-3 text-xs font-bold"
          >
            <BellOff className="size-3.5" aria-hidden />
            Desactivar avisos
          </Button>
        </div>
      </div>
    )
  }

  return (
    <Button
      type="button"
      variant="outline"
      disabled={procesando}
      onClick={() => void activar()}
      className="h-11 w-full gap-2 rounded-2xl text-sm font-bold"
    >
      <Bell className="size-4" aria-hidden />
      {procesando ? 'Activando…' : 'Activar avisos en este dispositivo'}
    </Button>
  )
}
