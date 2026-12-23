'use client'

import { Wifi, WifiOff } from 'lucide-react'
import { useHato } from '@/lib/store'

export function OnlineBadge() {
  const { enLinea, pendientes } = useHato()
  const Icono = enLinea ? Wifi : WifiOff

  return (
    <p
      role="status"
      className={
        enLinea
          ? 'mt-2 inline-flex items-center gap-2 rounded-full bg-primary-foreground/15 px-3 py-1 text-sm font-semibold'
          : 'mt-2 inline-flex items-center gap-2 rounded-full bg-warning px-3 py-1 text-sm font-bold text-warning-foreground'
      }
    >
      <Icono className="size-4" aria-hidden />
      {enLinea
        ? 'En línea · sincronizado'
        : `Sin conexión · ${pendientes} ${pendientes === 1 ? 'pendiente' : 'pendientes'}`}
    </p>
  )
}
