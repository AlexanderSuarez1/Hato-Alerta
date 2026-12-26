'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { FichaView } from '@/components/ficha-view'
import { buttonVariants } from '@/components/ui/button'

export function VacaQueryView() {
  const searchParams = useSearchParams()
  const id = searchParams.get('id')

  if (!id) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-xl font-semibold">No se indicó qué vaca abrir.</p>
        <Link
          href="/hato"
          className={buttonVariants({ className: 'h-14 px-6 text-lg font-bold' })}
        >
          Volver al hato
        </Link>
      </div>
    )
  }

  return <FichaView id={id} />
}
