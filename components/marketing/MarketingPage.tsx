import type { ReactNode } from 'react'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { PublicPagePanel } from './PublicPagePanel'
import { MarketingHeader, MarketingFooter } from '@/components/MarketingChrome'

export function MarketingPage({ children, industry, mainClassName, panel }: {
  children: ReactNode; industry?: string; mainClassName?: string; panel?: boolean
}) {
  if (panel) return <PublicPagePanel><div className="marketing-editorial">
    <main id="main-content" className={mainClassName}>{children}</main>
  </div></PublicPagePanel>
  return <div className="marketing-editorial">
    <MarketingHeader industry={industry} />
    <main id="main-content" className={mainClassName}>{children}</main>
    <MarketingFooter industry={industry} />
  </div>
}

export function PageHero({ title, accent, lead, children, media }: {
  title: string; accent?: string; lead?: ReactNode; children?: ReactNode; media?: ReactNode
}) {
  return <section className="public-hero">
    <div className="editorial-wrap">
      <div className="opening-copy">
        <EditorialTitle level={1} lead={title} accent={accent} />
        {(lead || children) && <div className="public-hero-detail">
          {lead && <p>{lead}</p>}
          {children && <div className="public-hero-actions">{children}</div>}
        </div>}
      </div>
      {media && <div className="public-hero-media">{media}</div>}
    </div>
  </section>
}
