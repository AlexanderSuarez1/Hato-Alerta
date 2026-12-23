'use client'

import { useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { AlertTriangle, ArrowLeft, CloudOff } from 'lucide-react'
import { AlertaItem, textoRelativo } from '@/components/alerta-item'
import { EstadoBadge } from '@/components/estado-badge'
import { EventoForm } from '@/components/evento-form'
import { Button, buttonVariants } from '@/components/ui/button'
import { diasEntre, formatearFecha } from '@/lib/fechas'
import {
  diasAbiertos,
  enRiesgo,
  nivelAlerta,
  ordenarAlertas,
  proximaAlerta,
  siguientePaso,
} from '@/lib/rules'
import { useHato } from '@/lib/store'
import type { TipoEvento } from '@/lib/types'
import { etiquetaVaca } from '@/lib/validacion'

const TIPOS: TipoEvento[] = ['Parto', 'Celo', 'Servicio', 'Tacto']

function textoProximo(tipo: string, dias: number): string {
  if (dias >= 2) return `Próximo: ${tipo} en ${dias} días`
  return `Próximo: ${tipo} · ${textoRelativo(dias).toLowerCase()}`
}

export function FichaView({ id }: { id: string }) {
  const { animales, eventos, alertas, hoy, marcarHecha } = useHato()
  const [tipo, setTipo] = useState<TipoEvento | null>(null)
  const [otroEvento, setOtroEvento] = useState(false)
  const [marcandoId, setMarcandoId] = useState<string | null>(null)

  async function completar(alertaId: string) {
    if (marcandoId) return
    setMarcandoId(alertaId)
    const resultado = await marcarHecha(alertaId)
    setMarcandoId(null)
    if (!resultado.ok) toast.error(resultado.error)
  }

  const animal = animales.find((a) => a.id === id)

  if (!animal) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-xl font-semibold">No se encontró esta vaca.</p>
        <Link
          href="/hato"
          className={buttonVariants({ className: 'h-14 px-6 text-lg font-bold' })}
        >
          Volver al hato
        </Link>
      </div>
    )
  }

  const da = diasAbiertos(animal, hoy)
  const riesgo = enRiesgo(animal, hoy)
  const pendientes = ordenarAlertas(
    alertas.filter((a) => a.animalId === id && a.estado === 'Pendiente'),
  )
  const proxima = proximaAlerta(alertas, id)
  const paso = siguientePaso(animal)
  const historial = eventos
    .filter((e) => e.animalId === id)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id))

  return (
    <div className="flex flex-col gap-7">
      <Link
        href="/hato"
        className="flex h-11 w-fit items-center gap-2 text-lg font-bold text-primary"
      >
        <ArrowLeft className="size-5" aria-hidden />
        Hato
      </Link>

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-4xl font-extrabold">{etiquetaVaca(animal)}</h2>
        <p className="text-lg text-muted-foreground">
          {animal.raza} · {animal.edad} {animal.edad === 1 ? 'año' : 'años'}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <EstadoBadge estado={animal.estado} className="h-9 px-4 text-base" />
          <span className="text-lg font-bold">
            {da === null ? 'Días abiertos: —' : `Días abiertos: ${da}`}
          </span>
        </div>
        {riesgo && (
          <p
            role="alert"
            className="flex items-center gap-3 rounded-2xl bg-destructive p-4 text-lg font-bold text-background"
          >
            <AlertTriangle className="size-7 shrink-0" aria-hidden />
            Vaca en riesgo: avisar al veterinario
          </p>
        )}
        <p
          className={
            proxima
              ? 'rounded-2xl border-2 bg-card p-4 text-xl font-bold'
              : 'text-lg text-muted-foreground'
          }
        >
          {proxima
            ? textoProximo(proxima.tipo, diasEntre(hoy, proxima.fecha))
            : 'Próximo: sin avisos pendientes'}
        </p>
      </section>

      <section aria-labelledby="registrar" className="flex flex-col gap-3">
        <h3 id="registrar" className="font-heading text-2xl font-bold">
          Registrar evento
        </h3>
        {tipo ? (
          <EventoForm
            key={tipo}
            animalId={id}
            tipo={tipo}
            onTerminar={() => {
              setTipo(null)
              setOtroEvento(false)
            }}
          />
        ) : otroEvento ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              {TIPOS.map((t) => (
                <Button
                  key={t}
                  variant={t === 'Parto' ? 'default' : 'secondary'}
                  onClick={() => setTipo(t)}
                  className="h-20 rounded-2xl text-xl font-bold"
                >
                  {t}
                </Button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setOtroEvento(false)}
              className="h-11 w-fit text-lg font-bold text-primary underline underline-offset-4"
            >
              Volver
            </button>
          </>
        ) : (
          <>
            <Button
              onClick={() => setTipo(paso.tipo)}
              className="h-20 rounded-2xl text-2xl font-bold"
            >
              {paso.etiqueta}
            </Button>
            <button
              type="button"
              onClick={() => setOtroEvento(true)}
              className="h-11 w-fit text-lg font-bold text-primary underline underline-offset-4"
            >
              Otro evento
            </button>
          </>
        )}
      </section>

      <section aria-labelledby="avisos" className="flex flex-col gap-3">
        <h3 id="avisos" className="font-heading text-2xl font-bold">
          Avisos de esta vaca
        </h3>
        {pendientes.length === 0 ? (
          <p className="text-lg text-muted-foreground">Sin avisos pendientes.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {pendientes.map((a) => (
              <AlertaItem
                key={a.id}
                alerta={a}
                animal={animal}
                nivel={nivelAlerta(a, hoy)}
                hoy={hoy}
                guardando={marcandoId === a.id}
                onHecho={() => void completar(a.id)}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="historial" className="flex flex-col gap-3">
        <h3 id="historial" className="font-heading text-2xl font-bold">
          Historial
        </h3>
        {historial.length === 0 ? (
          <p className="text-lg text-muted-foreground">Todavía no hay eventos.</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-2xl border-2 bg-card">
            {historial.map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-3 p-4">
                <div>
                  <p className="text-lg font-bold">
                    {e.tipo}
                    {e.tipo === 'Tacto' && e.detalle ? ` · Preñada: ${e.detalle}` : ''}
                  </p>
                  <p className="text-base text-muted-foreground">
                    {formatearFecha(e.fecha)}
                    {e.tipo !== 'Tacto' && e.detalle ? ` · ${e.detalle}` : ''}
                  </p>
                </div>
                {!e.sincronizado && (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-warning px-3 py-1 text-sm font-bold text-warning-foreground">
                    <CloudOff className="size-4" aria-hidden />
                    Sin enviar
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
