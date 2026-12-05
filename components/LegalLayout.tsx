import { HeadingText } from '@/components/HeadingText'
import type { ReactNode } from 'react'
import { MarketingPage, PageHero } from '@/components/marketing/MarketingPage'

export type LegalSection = { heading: string; content: ReactNode }

type Page = 'terms' | 'privacy' | 'refunds'

const TABS: { key: Page; label: string; href: string }[] = [
  { key: 'terms', label: 'Terms', href: '/terms' },
  { key: 'privacy', label: 'Privacy', href: '/privacy' },
  { key: 'refunds', label: 'Refunds', href: '/refunds' },
]

interface Props {
  page: Page
  title: readonly [lead: string, accent: string]
  updated?: string
  sections: LegalSection[]
}

export default function LegalLayout({ page, title, updated, sections }: Props) {
  return (
    <MarketingPage>
      <PageHero title={title[0]} accent={title[1]} lead={updated} />
      <div className="editorial-wrap editorial-body">

        <nav className="legal-tabs" aria-label="Policy pages">
          {TABS.map(tab => (
            <a key={tab.key} href={tab.href} aria-current={page === tab.key ? 'page' : undefined}>
              {tab.label}
            </a>
          ))}
        </nav>

        <div className="legal-sections">
          {sections.map(section => (
            <section key={section.heading} className="legal-section">
              <h2><HeadingText>{section.heading}</HeadingText></h2>
              <div className="legal-section-content">{section.content}</div>
            </section>
          ))}
        </div>

        <p className="legal-contact">
          Questions? <a href="mailto:support@replova.app">support@replova.app</a>
        </p>
      </div>
    </MarketingPage>
  )
}
