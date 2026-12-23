import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { EstadoAnimal } from '@/lib/types'

const ESTILOS: Record<EstadoAnimal, string> = {
  Vacía: 'border-border bg-muted text-foreground',
  'Vigilancia celo': 'bg-warning text-warning-foreground',
  Servida: 'bg-secondary text-secondary-foreground',
  Preñada: 'bg-primary text-primary-foreground',
  Seca: 'bg-accent text-accent-foreground',
}

export function EstadoBadge({
  estado,
  className,
}: {
  estado: EstadoAnimal
  className?: string
}) {
  return (
    <Badge className={cn('h-7 px-3 text-sm font-bold', ESTILOS[estado], className)}>
      {estado}
    </Badge>
  )
}
