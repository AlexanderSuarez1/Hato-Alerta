import { FichaView } from '@/components/ficha-view'

export default async function FichaPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return <FichaView id={id} />
}
