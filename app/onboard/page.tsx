import { AccountForm } from '@/components/auth/AccountForm'
import { safeRedirectPath } from '@/lib/safeRedirect'
import AddLocationFlow from './AddLocationFlow'
import { PublicPagePanel } from '@/components/marketing/PublicPagePanel'
import type { Viewport } from 'next'

export async function generateViewport({
  searchParams,
}: {
  searchParams: Promise<{ add?: string }>
}): Promise<Viewport> {
  return (await searchParams).add === 'true'
    ? {}
    : { interactiveWidget: 'resizes-content' }
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ add?: string }>
}) {
  return {
    title:
      (await searchParams).add === 'true'
        ? 'Add a location'
        : 'Create an account',
  }
}
export default async function OnboardPage({
  searchParams,
}: {
  searchParams: Promise<{ add?: string; intent?: string; next?: string }>
}) {
  const query = await searchParams
  if (query.add === 'true')
    return <AddLocationFlow connectAfterAdd={query.intent === 'google'} />
  return <PublicPagePanel><AccountForm mode="signup" next={safeRedirectPath(query.next)} /></PublicPagePanel>
}
