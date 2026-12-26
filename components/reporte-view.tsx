'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { AlertTriangle, Download, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatearFecha } from '@/lib/fechas'
import { diasAbiertos, enRiesgo, proximaAlerta, resumenHato } from '@/lib/rules'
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

function escaparCSV(valor: string | number): string {
  const texto = String(valor)
  if (texto.includes(',') || texto.includes('"') || texto.includes('\n')) {
    return `"${texto.replaceAll('"', '""')}"`
  }
  return texto
}

export function ReporteView() {
  const { animales, alertas, hoy, usuario } = useHato()
  const activas = useMemo(() => animales.filter((a) => a.activa), [animales])
  const idsActivas = useMemo(
    () => new Set(activas.map((a) => a.id)),
    [activas],
  )
  const r = useMemo(() => resumenHato(activas, hoy), [activas, hoy])
  const riesgo = useMemo(
    () => activas.filter((a) => enRiesgo(a, hoy)),
    [activas, hoy],
  )
  const pendientes = useMemo(
    () =>
      alertas.filter(
        (a) => a.estado === 'Pendiente' && idsActivas.has(a.animalId),
      ).length,
    [alertas, idsActivas],
  )

  function exportarCSV() {
    const encabezados = [
      'Número',
      'Nombre',
      'Raza',
      'Edad',
      'Estado',
      'Último parto',
      'Último servicio',
      'Días abiertos',
      'Próxima alerta',
    ]

    const filas = [...activas]
      .sort((a, b) => a.numero.localeCompare(b.numero, 'es', { numeric: true }))
      .map((a) => {
        const da = diasAbiertos(a, hoy)
        const prox = proximaAlerta(alertas, a.id)
        return [
          a.numero,
          a.nombre,
          a.raza,
          a.edad,
          a.estado,
          a.ultimoParto ?? '',
          a.ultimoServicio ?? '',
          da === null ? '' : da,
          prox ? `${prox.tipo} (${prox.fecha})` : '',
        ]
          .map(escaparCSV)
          .join(',')
      })

    const csv = `\uFEFF${[encabezados.join(','), ...filas].join('\r\n')}`
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = `hatoalerta-reporte-${hoy}.csv`
    document.body.appendChild(enlace)
    enlace.click()
    enlace.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="hidden border-b pb-4 print:block">
        <h1 className="font-heading text-3xl font-extrabold">HatoAlerta</h1>
        <p className="text-lg font-semibold">
          {usuario?.fincaNombre ?? 'Reporte del hato'}
        </p>
        <p className="text-sm text-muted-foreground">
          Fecha del reporte: {formatearFecha(hoy)}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-2xl font-bold">Reporte del hato</h2>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button
            type="button"
            variant="outline"
            onClick={exportarCSV}
            disabled={activas.length === 0}
            className="h-11 gap-2 rounded-xl font-bold"
          >
            <Download className="size-4" aria-hidden />
            Exportar CSV
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => window.print()}
            className="h-11 gap-2 rounded-xl font-bold"
          >
            <Printer className="size-4" aria-hidden />
            Imprimir / PDF
          </Button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3">
        <Cifra valor={r.total} texto="Vacas activas" />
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
                  href={`/vaca?id=${a.id}`}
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
