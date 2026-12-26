import { Suspense } from 'react'
import { VacaQueryView } from '@/components/vaca-query-view'

export default function VacaPage() {
  return (
    <Suspense
      fallback={
        <p className="py-8 text-center text-lg text-muted-foreground">
          Cargando vaca…
        </p>
      }
    >
      <VacaQueryView />
    </Suspense>
  )
}
