import Link from 'next/link'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { diasEntre, formatearFecha } from '@/lib/fechas'
import { cn } from '@/lib/utils'
import type { NivelAlerta } from '@/lib/rules'
import type { Alerta, Animal } from '@/lib/types'
import { etiquetaAviso, etiquetaVaca } from '@/lib/validacion'

export function textoRelativo(dias: number): string {
  if (dias === 0) return 'Hoy'
  if (dias === 1) return 'Mañana'
  if (dias === -1) return 'Venció ayer'
  if (dias < 0) return `Venció hace ${-dias} días`
  return `En ${dias} días`
}

const FONDO: Record<NivelAlerta, string> = {
  vencida: 'border-destructive/50 bg-destructive/10',
  proxima: 'border-warning bg-warning/30',
  normal: 'border-border bg-card',
}

const TEXTO_FECHA: Record<NivelAlerta, string> = {
  vencida: 'text-destructive font-bold',
  proxima: 'text-warning-foreground font-bold',
  normal: 'text-muted-foreground font-semibold',
}

export function AlertaItem({
  alerta,
  animal,
  nivel,
  hoy,
  onHecho,
  guardando,
}: {
  alerta: Alerta
  animal: Pick<Animal, 'numero' | 'nombre'>
  nivel: NivelAlerta
  hoy: string
  onHecho?: () => void
  guardando?: boolean
}) {
  return (
    <li
      className={cn(
        'flex items-center justify-between gap-3 rounded-2xl border-2 p-4',
        FONDO[nivel],
      )}
    >
      <div className="min-w-0">
        <Link
          href={`/vaca?id=${alerta.animalId}`}
          className="font-heading text-xl font-bold underline-offset-4 hover:underline"
        >
          {etiquetaAviso(animal)}
        </Link>
        <p className="text-lg leading-tight font-semibold">{alerta.tipo}</p>
        <p className={cn('text-base', TEXTO_FECHA[nivel])}>
          {textoRelativo(diasEntre(hoy, alerta.fecha))} ·{' '}
          {formatearFecha(alerta.fecha)}
        </p>
      </div>
      {onHecho && (
        <Button
          onClick={onHecho}
          disabled={guardando}
          className="h-14 shrink-0 gap-2 px-5 text-lg font-bold"
          aria-label={`Marcar como hecha: ${alerta.tipo} de la vaca ${etiquetaVaca(animal)}`}
        >
          <Check className="size-5" aria-hidden />
          {guardando ? 'Guardando…' : 'Hecho'}
        </Button>
      )}
    </li>
  )
}
