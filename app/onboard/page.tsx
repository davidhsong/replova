import { AccountForm } from '@/components/auth/AccountForm'
import { safeRedirectPath } from '@/lib/safeRedirect'
import AddLocationFlow from './AddLocationFlow'

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ add?: string }>
}) {
  return { title: (await searchParams).add === 'true' ? 'Add a location' : 'Create an account' }
}
export default async function OnboardPage({
  searchParams,
}: {
  searchParams: Promise<{ add?: string; intent?: string; next?: string }>
}) {
  const query = await searchParams
  if (query.add === 'true') return <AddLocationFlow connectAfterAdd={query.intent === 'google'} />
  return <AccountForm mode="signup" next={safeRedirectPath(query.next)} />
}
