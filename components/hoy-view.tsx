'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { AlertTriangle, ChevronRight, MessageCircle, PartyPopper } from 'lucide-react'
import { AlertaItem, textoRelativo } from '@/components/alerta-item'
import { PushToggle } from '@/components/push-toggle'
import {
  SolicitudesMayordomo,
  SolicitudesPropietario,
} from '@/components/solicitudes-panel'
import { diasEntre, formatearFecha } from '@/lib/fechas'
import { diasAbiertos, enRiesgo, nivelAlerta, ordenarAlertas } from '@/lib/rules'
import { useHato } from '@/lib/store'
import { etiquetaAviso, etiquetaVaca } from '@/lib/validacion'

export function HoyView() {
  const { animales, alertas, hoy, usuario, marcarHecha } = useHato()
  const [marcandoId, setMarcandoId] = useState<string | null>(null)

  async function completar(alertaId: string) {
    if (marcandoId) return
    setMarcandoId(alertaId)
    const resultado = await marcarHecha(alertaId)
    setMarcandoId(null)
    if (!resultado.ok) {
      toast.error(resultado.error)
      return
    }
    if (resultado.pendienteAprobacion) {
      toast.success('Enviado al propietario para confirmación')
    }
  }

  const activas = useMemo(() => animales.filter((a) => a.activa), [animales])

  const animalesPorId = useMemo(
    () => new Map(activas.map((a) => [a.id, a])),
    [activas],
  )

  const enPeligro = useMemo(
    () => activas.filter((a) => enRiesgo(a, hoy)),
    [activas, hoy],
  )

  const todasPendientes = useMemo(
    () =>
      ordenarAlertas(
        alertas.filter(
          (a) => a.estado === 'Pendiente' && animalesPorId.has(a.animalId),
        ),
      ),
    [alertas, animalesPorId],
  )

  const pendientes = useMemo(() => {
    const vistas = new Set<string>()
    return todasPendientes.filter((a) => {
      if (vistas.has(a.animalId)) return false
      vistas.add(a.animalId)
      return true
    })
  }, [todasPendientes])

  const urgentes = useMemo(
    () =>
      todasPendientes.filter((a) => {
        const nivel = nivelAlerta(a, hoy)
        return nivel === 'vencida' || nivel === 'proxima'
      }),
    [todasPendientes, hoy],
  )

  const urlWhatsApp = useMemo(() => {
    if (urgentes.length === 0) return null
    const nombreFinca = usuario?.fincaNombre ?? 'Mi finca'
    const lineas = urgentes.map((a) => {
      const vaca = animalesPorId.get(a.animalId) ?? { numero: '?', nombre: '' }
      const rel = textoRelativo(diasEntre(hoy, a.fecha))
      return `- ${etiquetaVaca(vaca)}: ${a.tipo} (${rel})`
    })
    const mensaje = [
      `HatoAlerta · ${nombreFinca}`,
      `Fecha: ${formatearFecha(hoy)}`,
      '',
      'Alertas urgentes:',
      ...lineas,
    ].join('\n')
    return `https://wa.me/?text=${encodeURIComponent(mensaje)}`
  }, [urgentes, usuario?.fincaNombre, animalesPorId, hoy])

  return (
    <div className="flex flex-col gap-6">
      <PushToggle />

      <SolicitudesPropietario />
      <SolicitudesMayordomo mostrarResueltas />

      {enPeligro.length > 0 && (
        <section aria-labelledby="riesgo" className="flex flex-col gap-3">
          <h2 id="riesgo" className="font-heading text-2xl font-bold text-destructive">
            Vacas en riesgo
          </h2>
          <ul className="flex flex-col gap-3">
            {enPeligro.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/vaca?id=${a.id}`}
                  className="flex items-center gap-3 rounded-2xl bg-destructive p-4 text-background"
                >
                  <AlertTriangle className="size-8 shrink-0" aria-hidden />
                  <span className="flex-1">
                    <span className="block font-heading text-xl font-bold">
                      {etiquetaAviso(a)} · {diasAbiertos(a, hoy)} días abiertos
                    </span>
                    <span className="block text-base font-semibold">
                      Vaca en riesgo: avisar al veterinario
                    </span>
                  </span>
                  <ChevronRight className="size-6 shrink-0" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="alertas" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="alertas" className="font-heading text-2xl font-bold">
            Tareas pendientes
          </h2>
          {urlWhatsApp && (
            <a
              href={urlWhatsApp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border bg-card px-3 text-xs font-bold text-primary hover:bg-muted"
            >
              <MessageCircle className="size-4" aria-hidden />
              Compartir por WhatsApp
            </a>
          )}
        </div>
        {pendientes.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-8 text-center">
            <PartyPopper className="size-10 text-primary" aria-hidden />
            <p className="text-lg font-semibold">No hay tareas pendientes</p>
            <p className="text-muted-foreground">
              Registra eventos en la ficha de cada vaca para recibir avisos.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {pendientes.map((alerta) => (
              <AlertaItem
                key={alerta.id}
                alerta={alerta}
                animal={
                  animalesPorId.get(alerta.animalId) ?? { numero: '?', nombre: '' }
                }
                nivel={nivelAlerta(alerta, hoy)}
                hoy={hoy}
                guardando={marcandoId === alerta.id}
                onHecho={() => void completar(alerta.id)}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
