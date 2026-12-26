const CACHE_NAME = 'hatoalerta-v5'

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

function esExcluida(pathname) {
  return (
    pathname.startsWith('/api/') ||
    pathname === '/miepoleo' ||
    pathname.startsWith('/miepoleo/') ||
    pathname.startsWith('/auth/') ||
    pathname === '/login' ||
    pathname === '/nueva-clave'
  )
}

function esEstatico(pathname) {
  return (
    pathname.startsWith('/_next/static/') ||
    pathname.startsWith('/icons/') ||
    pathname === '/manifest.webmanifest'
  )
}

function esRutaOperativa(pathname) {
  return (
    pathname === '/' ||
    pathname === '/hoy' ||
    pathname === '/hato' ||
    pathname.startsWith('/hato/') ||
    pathname === '/vaca' ||
    pathname === '/reporte' ||
    pathname.startsWith('/vacas/')
  )
}

function extraerActivosEstaticos(html) {
  const normalizado = html.replace(/\\\//g, '/')
  const coincidencias = normalizado.match(/\/_next\/static\/[^"'\s)\\<>]+/g)
  if (!coincidencias) return []
  return [...new Set(coincidencias)]
}

function esHtmlValido(response) {
  const contentType = response.headers.get('content-type') || ''
  return (
    response.ok &&
    !response.redirected &&
    response.type === 'basic' &&
    contentType.includes('text/html')
  )
}

function respuestaOfflineHtml() {
  const html =
    '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HatoAlerta · Sin conexión</title><style>body{font-family:system-ui,sans-serif;background:#fafaf6;color:#2e3326;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:24px;text-align:center}main{max-width:420px}h1{color:#2f6b45;margin:0 0 8px}p{line-height:1.5;margin:0}</style></head><body><main><h1>HatoAlerta</h1><p>Se requiere conexión inicial para cargar esta pantalla en el dispositivo. Vuelve a intentarlo cuando tengas señal.</p></main></body></html>'
  return new Response(html, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}

async function cacheFirst(request) {
  try {
    const cached = await caches.match(request)
    if (cached) return cached

    const response = await fetch(request)
    if (response.ok && response.type === 'basic') {
      const cache = await caches.open(CACHE_NAME)
      await cache.put(request, response.clone())
    }
    return response
  } catch {
    const cached = await caches.match(request)
    if (cached) return cached
    return new Response('', { status: 503 })
  }
}

async function networkFirstNavegacion(request, pathname) {
  try {
    const response = await fetch(request)
    if (esHtmlValido(response)) {
      const cache = await caches.open(CACHE_NAME)
      await cache.put(pathname, response.clone())
    }
    return response
  } catch {
    const cached = await caches.match(pathname)
    if (cached) return cached
    const fallback = await caches.match('/hoy')
    if (fallback) return fallback
    return respuestaOfflineHtml()
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  let url
  try {
    url = new URL(request.url)
  } catch {
    return
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return
  if (url.origin !== self.location.origin) return
  if (esExcluida(url.pathname)) return
  if (
    request.headers.get('RSC') === '1' ||
    request.headers.get('Next-Router-Prefetch') === '1' ||
    url.searchParams.has('_rsc')
  ) {
    return
  }

  if (esEstatico(url.pathname)) {
    event.respondWith(cacheFirst(request))
    return
  }

  if (request.mode === 'navigate' && esRutaOperativa(url.pathname)) {
    event.respondWith(networkFirstNavegacion(request, url.pathname))
  }
})

self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || data.type !== 'PRECACHE_ROUTES' || !Array.isArray(data.routes)) {
    return
  }

  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const route of data.routes) {
        if (typeof route !== 'string') continue
        try {
          const url = new URL(route, self.location.origin)
          if (url.origin !== self.location.origin || esExcluida(url.pathname)) {
            continue
          }
          const response = await fetch(url.pathname, { credentials: 'include' })
          const contentType = response.headers.get('content-type') || ''
          if (
            response.status === 200 &&
            !response.redirected &&
            contentType.includes('text/html')
          ) {
            const html = await response.clone().text()
            await cache.put(url.pathname, response.clone())

            const activos = extraerActivosEstaticos(html)
            for (const activo of activos) {
              try {
                const existente = await cache.match(activo)
                if (existente) continue
                const assetRes = await fetch(activo)
                if (assetRes.ok && assetRes.type === 'basic') {
                  await cache.put(activo, assetRes.clone())
                }
              } catch {
                // Si falla un chunk individual se intentará de nuevo luego
              }
            }
          }
        } catch {
          // Si falla una ruta al precachear se reintentará en la próxima sesión
        }
      }
    }),
  )
})

self.addEventListener('push', (event) => {
  let payload = {
    title: 'HatoAlerta',
    body: 'Tienes avisos pendientes en tu hato.',
    url: '/hoy',
  }

  if (event.data) {
    try {
      const parsed = event.data.json()
      payload = {
        title: parsed.title || payload.title,
        body: parsed.body || payload.body,
        url: parsed.url || payload.url,
      }
    } catch {
      payload.body = event.data.text() || payload.body
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: payload.url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const destino = (event.notification.data && event.notification.data.url) || '/hoy'

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientes) => {
        for (const cliente of clientes) {
          const urlCliente = new URL(cliente.url)
          if (urlCliente.origin === self.location.origin && 'focus' in cliente) {
            if ('navigate' in cliente) {
              return cliente.navigate(destino).then(() => cliente.focus())
            }
            return cliente.focus()
          }
        }
        return self.clients.openWindow(destino)
      }),
  )
})
