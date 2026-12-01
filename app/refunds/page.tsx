import type { Metadata } from 'next'
import LegalLayout from '@/components/LegalLayout'
import { refundSections } from '@/components/RefundPolicySections'
import { createPageMetadata } from '@/lib/seo'

export const metadata: Metadata = createPageMetadata({
  title: 'Refund Policy',
  description: 'Review Replova trial, cancellation, downgrade, and refund terms for paid subscriptions.',
  path: '/refunds',
})

export default function RefundPage() {
  return (
    <LegalLayout
      page="refunds"
      title="Refunds"
      kicker="Refund Policy"
      sections={refundSections}
    />
  )
}
