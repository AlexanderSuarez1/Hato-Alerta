'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Plus, Search } from 'lucide-react'
import { EstadoBadge } from '@/components/estado-badge'
import { VacaForm } from '@/components/vaca-form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { diasAbiertos, enRiesgo } from '@/lib/rules'
import { useHato } from '@/lib/store'
import { cn } from '@/lib/utils'
import { etiquetaVaca } from '@/lib/validacion'

export function HatoView() {
  const { animales, hoy, usuario } = useHato()
  const [busqueda, setBusqueda] = useState('')
  const [agregando, setAgregando] = useState(false)

  const lista = animales
    .filter((a) =>
      `${a.numero} ${a.nombre}`.toLowerCase().includes(busqueda.trim().toLowerCase()),
    )
    .sort((a, b) => a.numero.localeCompare(b.numero, 'es', { numeric: true }))

  if (agregando) return <VacaForm onTerminar={() => setAgregando(false)} />

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-2xl font-bold">
            Mi hato <span className="text-muted-foreground">({animales.length})</span>
          </h2>
          {usuario?.rol === 'propietario' && usuario.limiteAnimales !== null && (
            <p className="text-sm font-semibold text-muted-foreground">
              {animales.length} / {usuario.limiteAnimales} animales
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
          {animales.length === 0
            ? 'Todavía no hay vacas en tu hato. Toca "+ Vaca" para agregar la primera.'
            : 'No hay vacas con ese número o nombre.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {lista.map((a) => {
            const da = diasAbiertos(a, hoy)
            const riesgo = enRiesgo(a, hoy)
            return (
              <li key={a.id}>
                <Link
                  href={`/hato/${a.id}`}
                  className={cn(
                    'flex items-center gap-3 rounded-2xl border-2 p-4',
                    riesgo ? 'border-destructive/50 bg-destructive/10' : 'bg-card',
                  )}
                >
                  <div className="flex-1">
                    <p className="font-heading text-2xl font-bold">{etiquetaVaca(a)}</p>
                    <p className="text-base text-muted-foreground">
                      {a.raza} · {a.edad} {a.edad === 1 ? 'año' : 'años'}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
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
