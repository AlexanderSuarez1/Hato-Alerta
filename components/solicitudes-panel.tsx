'use client'

import { useState } from 'react'
import { Check, CheckCircle2, Clock, X, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatearFecha } from '@/lib/fechas'
import { useHato } from '@/lib/store'
import type { SolicitudCambio, TipoSolicitudCambio } from '@/lib/types'

const ETIQUETA_TIPO: Record<TipoSolicitudCambio, string> = {
  AGREGAR_VACA: 'Nueva vaca',
  EDITAR_VACA: 'Editar vaca',
  REGISTRAR_EVENTO: 'Nuevo evento',
  EDITAR_EVENTO: 'Corregir evento',
  MARCAR_HECHA: 'Tarea hecha',
}

const formatoHora = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})

function fechaLegible(iso: string) {
  try {
    return formatoHora.format(new Date(iso)).replace('.', '')
  } catch {
    return iso
  }
}

function detallesPayload(s: SolicitudCambio): string[] {
  const p = s.payload
  const items: string[] = []
  switch (s.tipo) {
    case 'AGREGAR_VACA': {
      if (p.raza) items.push(`Raza: ${String(p.raza)}`)
      if (p.edad) items.push(`Edad: ${String(p.edad)} años`)
      const reg = p.registro as { estado?: string } | undefined
      if (reg?.estado) items.push(`Estado inicial: ${reg.estado}`)
      break
    }
    case 'EDITAR_VACA': {
      if (p.numero) items.push(`Número: ${String(p.numero)}`)
      if (p.nombre) items.push(`Nombre: ${String(p.nombre)}`)
      if (p.raza) items.push(`Raza: ${String(p.raza)}`)
      if (p.edad) items.push(`Edad: ${String(p.edad)} años`)
      break
    }
    case 'REGISTRAR_EVENTO':
    case 'EDITAR_EVENTO': {
      if (typeof p.fecha === 'string' && p.fecha) {
        items.push(`Fecha: ${formatearFecha(p.fecha)}`)
      }
      if (typeof p.detalle === 'string' && p.detalle) {
        items.push(`Detalle: ${p.detalle}`)
      }
      break
    }
    case 'MARCAR_HECHA':
      break
  }
  return items
}

export function SolicitudesPropietario() {
  const { usuario, solicitudes, aprobarSolicitud, rechazarSolicitud } = useHato()
  const [procesandoId, setProcesandoId] = useState<string | null>(null)
  const [rechazandoId, setRechazandoId] = useState<string | null>(null)
  const [nota, setNota] = useState('')

  if (usuario?.rol !== 'propietario') return null

  const pendientes = solicitudes.filter((s) => s.estado === 'pendiente')
  if (pendientes.length === 0) return null

  async function aprobar(id: string) {
    if (procesandoId) return
    setProcesandoId(id)
    const res = await aprobarSolicitud(id)
    setProcesandoId(null)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    toast.success('Cambio aprobado y aplicado')
  }

  async function rechazar(id: string) {
    if (procesandoId) return
    setProcesandoId(id)
    const res = await rechazarSolicitud(id, nota)
    setProcesandoId(null)
    setRechazandoId(null)
    setNota('')
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    toast.success('Solicitud rechazada')
  }

  return (
    <section aria-labelledby="por-confirmar" className="flex flex-col gap-3">
      <h2 id="por-confirmar" className="font-heading text-2xl font-bold text-primary">
        Por confirmar ({pendientes.length})
      </h2>
      <ul className="flex flex-col gap-3">
        {pendientes.map((s) => {
          const detalles = detallesPayload(s)
          const ocupado = procesandoId === s.id
          const rechazando = rechazandoId === s.id
          return (
            <li
              key={s.id}
              className="flex flex-col gap-3 rounded-2xl border-2 border-warning bg-warning/20 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-lg font-bold leading-tight">{s.resumen}</p>
                  <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                    {s.solicitanteNombre} · {fechaLegible(s.createdAt)}
                  </p>
                </div>
                <Badge className="bg-warning text-warning-foreground font-bold">
                  {ETIQUETA_TIPO[s.tipo]}
                </Badge>
              </div>

              {detalles.length > 0 && (
                <p className="text-sm font-medium text-foreground/85">
                  {detalles.join(' · ')}
                </p>
              )}

              {rechazando ? (
                <div className="flex flex-col gap-2 rounded-xl bg-background p-3">
                  <Input
                    value={nota}
                    onChange={(e) => setNota(e.target.value)}
                    placeholder="Motivo del rechazo (opcional)"
                    maxLength={140}
                    className="h-10 rounded-lg text-sm"
                  />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={ocupado}
                      onClick={() => void rechazar(s.id)}
                      className="h-10 flex-1 rounded-xl font-bold"
                    >
                      {ocupado ? 'Guardando…' : 'Confirmar rechazo'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setRechazandoId(null)
                        setNota('')
                      }}
                      className="h-10 rounded-xl font-bold"
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    disabled={ocupado}
                    onClick={() => void aprobar(s.id)}
                    className="h-11 gap-1.5 rounded-xl font-bold"
                  >
                    <Check className="size-4" aria-hidden />
                    {ocupado ? 'Aplicando…' : 'Aprobar'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={ocupado}
                    onClick={() => {
                      setRechazandoId(s.id)
                      setNota('')
                    }}
                    className="h-11 gap-1.5 rounded-xl border-destructive/40 bg-background font-bold text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <X className="size-4" aria-hidden />
                    Rechazar
                  </Button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function SolicitudesMayordomo({
  mostrarResueltas = false,
}: {
  mostrarResueltas?: boolean
}) {
  const { usuario, solicitudes, cancelarSolicitud } = useHato()
  const [cancelandoId, setCancelandoId] = useState<string | null>(null)

  if (usuario?.rol !== 'mayordomo') return null

  const pendientes = solicitudes.filter((s) => s.estado === 'pendiente')
  const resueltas = mostrarResueltas
    ? solicitudes.filter((s) => s.estado !== 'pendiente').slice(0, 5)
    : []

  if (pendientes.length === 0 && resueltas.length === 0) return null

  async function cancelar(id: string) {
    if (cancelandoId) return
    setCancelandoId(id)
    const res = await cancelarSolicitud(id)
    setCancelandoId(null)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    toast.success('Solicitud cancelada')
  }

  return (
    <section
      aria-labelledby="espera-confirmacion"
      className="flex flex-col gap-3 rounded-2xl border-2 border-dashed bg-card p-4"
    >
      {pendientes.length > 0 && (
        <>
          <div className="flex items-center gap-2">
            <Clock className="size-4 animate-pulse text-warning-foreground" aria-hidden />
            <h2 id="espera-confirmacion" className="text-base font-bold">
              En espera de confirmación ({pendientes.length})
            </h2>
          </div>
          <ul className="flex flex-col gap-2">
            {pendientes.map((s) => (
              <li
                key={s.id}
                className="flex items-start justify-between gap-2 rounded-xl bg-muted/50 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold">{s.resumen}</p>
                  <p className="text-xs text-muted-foreground">
                    {ETIQUETA_TIPO[s.tipo]} · {fechaLegible(s.createdAt)}
                  </p>
                </div>
                {s.solicitadoPor === usuario.id && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={cancelandoId === s.id}
                    onClick={() => void cancelar(s.id)}
                    className="h-8 shrink-0 rounded-lg px-2.5 text-xs font-bold"
                  >
                    {cancelandoId === s.id ? '…' : 'Cancelar'}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {resueltas.length > 0 && (
        <div className="flex flex-col gap-2 pt-1">
          <p className="text-xs font-bold text-muted-foreground">
            Respuestas recientes
          </p>
          <ul className="flex flex-col gap-2">
            {resueltas.map((s) => (
              <li
                key={s.id}
                className="flex flex-col gap-1 rounded-xl border px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{s.resumen}</span>
                  {s.estado === 'aprobada' ? (
                    <span className="inline-flex shrink-0 items-center gap-1 font-bold text-primary">
                      <CheckCircle2 className="size-3.5" aria-hidden />
                      Aprobada
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 font-bold text-destructive">
                      <XCircle className="size-3.5" aria-hidden />
                      Rechazada
                    </span>
                  )}
                </div>
                {s.notaPropietario && (
                  <p className="text-muted-foreground">Nota: {s.notaPropietario}</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
