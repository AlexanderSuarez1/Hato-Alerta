'use client'

import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { diasAbiertos, enRiesgo, resumenHato } from '@/lib/rules'
import { useHato } from '@/lib/store'
import { etiquetaVaca } from '@/lib/validacion'

function Cifra({ valor, texto }: { valor: string | number; texto: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border-2 bg-card p-4">
      <dd className="font-heading text-4xl font-extrabold">{valor}</dd>
      <dt className="text-base font-semibold text-muted-foreground">{texto}</dt>
    </div>
  )
}

export function ReporteView() {
  const { animales, alertas, hoy } = useHato()
  const r = resumenHato(animales, hoy)
  const riesgo = animales.filter((a) => enRiesgo(a, hoy))
  const pendientes = alertas.filter((a) => a.estado === 'Pendiente').length

  return (
    <div className="flex flex-col gap-8">
      <h2 className="font-heading text-2xl font-bold">Reporte del hato</h2>

      <dl className="grid grid-cols-2 gap-3">
        <Cifra valor={r.total} texto="Vacas en total" />
        <Cifra valor={r.prenadas} texto="Preñadas" />
        <Cifra valor={r.vacias} texto="No preñadas" />
        <Cifra
          valor={r.promedioDA === null ? '—' : r.promedioDA}
          texto="Promedio de días abiertos"
        />
        <Cifra valor={r.enRiesgo} texto="Vacas en riesgo" />
        <Cifra valor={pendientes} texto="Tareas pendientes" />
      </dl>

      <section aria-labelledby="lista-riesgo" className="flex flex-col gap-3">
        <h3 id="lista-riesgo" className="font-heading text-2xl font-bold">
          Vacas en riesgo
        </h3>
        {riesgo.length === 0 ? (
          <p className="text-lg text-muted-foreground">
            Ninguna vaca pasa de 120 días abiertos.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {riesgo.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/hato/${a.id}`}
                  className="flex items-center gap-3 rounded-2xl border-2 border-destructive/50 bg-destructive/10 p-4"
                >
                  <AlertTriangle className="size-6 shrink-0 text-destructive" aria-hidden />
                  <span className="text-lg font-bold">
                    {etiquetaVaca(a)} · {diasAbiertos(a, hoy)} días abiertos
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
