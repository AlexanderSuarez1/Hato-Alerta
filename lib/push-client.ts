export function urlBase64ToUint8Array(
  base64String: string,
): Uint8Array<ArrayBuffer> {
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

export function soportadoPush(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

function clavesIguales(
  actual: ArrayBuffer | null,
  esperada: Uint8Array<ArrayBuffer>,
): boolean {
  if (!actual) return false
  const bytesActual = new Uint8Array(actual)
  if (bytesActual.length !== esperada.length) return false
  for (let i = 0; i < bytesActual.length; i += 1) {
    if (bytesActual[i] !== esperada[i]) return false
  }
  return true
}

let ultimaClaveSincronizada: string | null = null
let enCurso: Promise<'activo' | 'inactivo' | 'bloqueado' | 'no-soportado'> | null =
  null

export function limpiarSyncPush() {
  ultimaClaveSincronizada = null
}

export function marcarSyncPush(userId: string, endpoint: string) {
  ultimaClaveSincronizada = `${userId}:${endpoint}`
}

export async function sincronizarSuscripcionPush(
  userId: string,
): Promise<'activo' | 'inactivo' | 'bloqueado' | 'no-soportado'> {
  if (!soportadoPush()) return 'no-soportado'
  if (Notification.permission === 'denied') return 'bloqueado'
  if (Notification.permission !== 'granted') return 'inactivo'

  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
  if (!vapidPublicKey) return 'inactivo'

  if (enCurso) return enCurso

  enCurso = (async () => {
    try {
      const reg = await navigator.serviceWorker.ready
      let sub = await reg.pushManager.getSubscription()
      if (!sub) return 'inactivo'

      const claveEsperada = urlBase64ToUint8Array(vapidPublicKey)
      if (!clavesIguales(sub.options.applicationServerKey, claveEsperada)) {
        await sub.unsubscribe()
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: claveEsperada,
        })
      }

      const claveSync = `${userId}:${sub.endpoint}`
      if (ultimaClaveSincronizada === claveSync) return 'activo'

      if (!navigator.onLine) return 'inactivo'

      const res = await fetch('/api/push/suscripcion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sub.toJSON()),
      })

      if (!res.ok) return 'inactivo'

      ultimaClaveSincronizada = claveSync
      return 'activo'
    } catch {
      return 'inactivo'
    } finally {
      enCurso = null
    }
  })()

  return enCurso
}

export async function desvincularPushAlSalir() {
  limpiarSyncPush()
  if (!soportadoPush() || !navigator.onLine) return
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (!sub) return
    await fetch('/api/push/suscripcion', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    })
  } catch {
    // No bloquea el cierre de sesión si falla la red
  }
}
