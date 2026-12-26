'use client'

import { useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { AlertTriangle, ChevronRight, PartyPopper } from 'lucide-react'
import { AlertaItem } from '@/components/alerta-item'
import { diasAbiertos, enRiesgo, nivelAlerta, ordenarAlertas } from '@/lib/rules'
import { useHato } from '@/lib/store'
import { etiquetaAviso } from '@/lib/validacion'

export function HoyView() {
  const { animales, alertas, hoy, marcarHecha } = useHato()
  const [marcandoId, setMarcandoId] = useState<string | null>(null)

  async function completar(alertaId: string) {
    if (marcandoId) return
    setMarcandoId(alertaId)
    const resultado = await marcarHecha(alertaId)
    setMarcandoId(null)
    if (!resultado.ok) toast.error(resultado.error)
  }

  const activas = animales.filter((a) => a.activa)
  const enPeligro = activas.filter((a) => enRiesgo(a, hoy))
  const idsVigentes = new Set(activas.map((a) => a.id))
  const vistas = new Set<string>()
  const pendientes = ordenarAlertas(
    alertas.filter((a) => a.estado === 'Pendiente' && idsVigentes.has(a.animalId)),
  ).filter((a) => {
    if (vistas.has(a.animalId)) return false
    vistas.add(a.animalId)
    return true
  })
  const animalDe = (id: string) =>
    activas.find((a) => a.id === id) ?? { numero: '?', nombre: '' }

  return (
    <div className="flex flex-col gap-8">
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
        <h2 id="alertas" className="font-heading text-2xl font-bold">
          Tareas pendientes
        </h2>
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
                animal={animalDe(alerta.animalId)}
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
