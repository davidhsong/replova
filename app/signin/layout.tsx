import type { Metadata } from 'next'
import { createPageMetadata } from '@/lib/seo'

import { PublicPagePanel } from '@/components/marketing/PublicPagePanel'

export const viewport = {interactiveWidget:'resizes-content'} as const
export const metadata: Metadata = createPageMetadata({
  title: 'Sign In',
  description: 'Sign in to review private feedback and connect it to your existing business workflows.',
  path: '/signin',
})

export default function SignInLayout({ children }: { children: React.ReactNode }) {
  return <PublicPagePanel>{children}</PublicPagePanel>
}
