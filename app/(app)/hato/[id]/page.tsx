import { redirect } from 'next/navigation'

export default async function FichaRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  redirect(`/vaca?id=${encodeURIComponent(id)}`)
}
