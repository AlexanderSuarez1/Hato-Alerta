'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Plus, Search } from 'lucide-react'
import { EstadoBadge } from '@/components/estado-badge'
import { SolicitudesMayordomo } from '@/components/solicitudes-panel'
import { VacaForm } from '@/components/vaca-form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatearFecha } from '@/lib/fechas'
import { diasAbiertos, enRiesgo } from '@/lib/rules'
import { useHato } from '@/lib/store'
import { cn } from '@/lib/utils'
import { etiquetaVaca } from '@/lib/validacion'

export function HatoView() {
  const { animales, hoy, usuario } = useHato()
  const [busqueda, setBusqueda] = useState('')
  const [agregando, setAgregando] = useState(false)
  const [verBajas, setVerBajas] = useState(false)

  const activas = useMemo(() => animales.filter((a) => a.activa), [animales])
  const dadasDeBaja = useMemo(() => animales.filter((a) => !a.activa), [animales])
  const base = verBajas ? dadasDeBaja : activas

  const lista = useMemo(() => {
    const termino = busqueda.trim().toLowerCase()
    return base
      .filter((a) =>
        `${a.numero} ${a.nombre}`.toLowerCase().includes(termino),
      )
      .sort((a, b) => a.numero.localeCompare(b.numero, 'es', { numeric: true }))
  }, [base, busqueda])

  if (agregando) return <VacaForm onTerminar={() => setAgregando(false)} />

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-2xl font-bold">
            Mi hato <span className="text-muted-foreground">({activas.length})</span>
          </h2>
          {usuario?.rol === 'propietario' && usuario.limiteAnimales !== null && (
            <p className="text-sm font-semibold text-muted-foreground">
              {activas.length} / {usuario.limiteAnimales} animales
            </p>
          )}
        </div>
        <Button
          onClick={() => setAgregando(true)}
          className="h-14 gap-2 px-5 text-lg font-bold"
        >
          <Plus className="size-5" aria-hidden />
          Vaca
        </Button>
      </div>

      <SolicitudesMayordomo />

      {dadasDeBaja.length > 0 && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setVerBajas(false)}
            className={cn(
              'h-10 rounded-xl border px-3 text-sm font-bold',
              !verBajas
                ? 'border-primary bg-primary text-primary-foreground'
                : 'bg-card text-muted-foreground',
            )}
          >
            Activas ({activas.length})
          </button>
          <button
            type="button"
            onClick={() => setVerBajas(true)}
            className={cn(
              'h-10 rounded-xl border px-3 text-sm font-bold',
              verBajas
                ? 'border-primary bg-primary text-primary-foreground'
                : 'bg-card text-muted-foreground',
            )}
          >
            Dadas de baja ({dadasDeBaja.length})
          </button>
        </div>
      )}

      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por número o nombre"
          aria-label="Buscar vaca por número o nombre"
          className="h-14 rounded-2xl pl-12 text-lg md:text-lg"
        />
      </div>

      {lista.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed p-8 text-center text-lg text-muted-foreground">
          {base.length === 0
            ? verBajas
              ? 'No hay vacas dadas de baja.'
              : 'Todavía no hay vacas en tu hato. Toca "+ Vaca" para agregar la primera.'
            : 'No hay vacas con ese número o nombre.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {lista.map((a) => {
            const da = a.activa ? diasAbiertos(a, hoy) : null
            const riesgo = a.activa && enRiesgo(a, hoy)
            return (
              <li key={a.id}>
                <Link
                  href={`/vaca?id=${a.id}`}
                  className={cn(
                    'flex items-center gap-3 rounded-2xl border-2 p-4',
                    !a.activa
                      ? 'border-dashed bg-muted/40 opacity-85'
                      : riesgo
                        ? 'border-destructive/50 bg-destructive/10'
                        : 'bg-card',
                  )}
                >
                  <div className="flex-1">
                    <p className="font-heading text-2xl font-bold">{etiquetaVaca(a)}</p>
                    <p className="text-base text-muted-foreground">
                      {a.raza} · {a.edad} {a.edad === 1 ? 'año' : 'años'}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {a.activa ? (
                        <>
                          <EstadoBadge estado={a.estado} />
                          <span
                            className={cn(
                              'text-base font-bold',
                              riesgo ? 'text-destructive' : 'text-muted-foreground',
                            )}
                          >
                            {da === null ? 'DA: —' : `DA: ${da} días`}
                            {riesgo && ' · En riesgo'}
                          </span>
                        </>
                      ) : (
                        <span className="text-sm font-bold text-muted-foreground">
                          Baja: {a.motivoBaja ?? 'Sin motivo'}
                          {a.fechaBaja ? ` · ${formatearFecha(a.fechaBaja)}` : ''}
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="size-6 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
