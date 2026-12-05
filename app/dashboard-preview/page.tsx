import { HeadingText } from '@/components/HeadingText'
import type { Metadata } from 'next'
import Link from 'next/link'
import { createPageMetadata } from '@/lib/seo'
import { LiveDashboardDemo } from '@/components/marketing/LiveDashboardDemo'
import { MarketingPage } from '@/components/marketing/MarketingPage'

export const metadata: Metadata = {
  ...createPageMetadata({
    title: 'Dashboard Preview',
    description: 'Explore a fictional location’s feedback and a sample service-business dashboard.',
    path: '/dashboard-preview',
  }),
  robots: { index: false, follow: false },
}

export default function DashboardPreviewPage() {
  return (
    <MarketingPage mainClassName="dash-preview-page">
      <div className="dash-preview-banner">
        <span>
          <strong>Replova overview.</strong>{' '}
          A read-only illustration of how businesses collect feedback and track fixes.
        </span>
        <div className="dash-preview-links">
          <Link href="/">Back to homepage</Link>
          <Link href="/signin">Go to secure sign in</Link>
        </div>
      </div>
      <section className="pilot sample" id="sample-issue">
        <header>
          <small>Sample feedback · Fictional location</small>
          <h1><HeadingText display accent="needs attention">What</HeadingText></h1>
          <p>Northstar Auto Care · Riverside branch · July to September</p>
        </header>
        <details className="issue-bar">
          <summary>
            After-hours drop-off · 2 of 12 submissions
            <meter min="0" max="12" value="2" />
          </summary>
          <p>Sample comment: “I found the key box, but I couldn’t tell where to leave my car.”</p>
          <p>Next action: mark the overnight parking spaces and update the drop-off instructions.</p>
        </details>
      </section>
      <LiveDashboardDemo />
    </MarketingPage>
  )
}
