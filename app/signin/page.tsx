import { AccountForm } from '@/components/auth/AccountForm'
import { safeRedirectPath } from '@/lib/safeRedirect'

type Props = { searchParams: Promise<{ next?: string; error?: string; purpose?: string }> }
export async function generateMetadata({ searchParams }: Props) {
  return {
    title:
      (await searchParams).error === 'invalid_link' ? 'This link is no longer valid' : 'Sign in',
  }
}
export default async function SignInPage({ searchParams }: Props) {
  const query = await searchParams
  return (
    <AccountForm
      mode={query.error === 'invalid_link' ? 'expired' : 'login'}
      next={safeRedirectPath(query.next)}
      purpose={query.purpose}
    />
  )
}
