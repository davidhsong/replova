import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AccountForm } from '@/components/auth/AccountForm'
import { safeRedirectPath } from '@/lib/safeRedirect'

export const metadata: Metadata = {
  title: 'Opening your workspace',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default async function EmailLinkEntry({ searchParams }: {
  searchParams: Promise<{ next?: string; code?: string; token_hash?: string; type?: string }>
}) {
  const { next: destination, code, token_hash, type } = await searchParams
  const next = safeRedirectPath(destination)
  if (code || (token_hash && type)) {
    const query = new URLSearchParams({ next })
    if (code) query.set('code', code)
    if (token_hash && type) {
      query.set('token_hash', token_hash)
      query.set('type', type)
    }
    redirect('/auth/callback?' + query)
  }
  return <AccountForm mode="login" next={next} linkEntry />
}
