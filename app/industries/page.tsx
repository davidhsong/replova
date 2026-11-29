import { ClosingDemo } from '@/components/marketing/ClosingDemo'
import { HeadingText } from '@/components/HeadingText'
import Link from 'next/link'
import { ArrowIcon, NavItemIcon } from '@/components/MarketingChrome'
import { MarketingPage, PageHero } from '@/components/marketing/MarketingPage'
import { industrySolutions } from '@/lib/industrySolutions'
import { createPageMetadata } from '@/lib/seo'

const description = 'Explore how operators collect private feedback, from drink pickup and hotel rooms to repair estimates and office visits.'
export const metadata = createPageMetadata({ title: 'Industries', description, path: '/industries' })

export default function IndustriesPage() {
  return <MarketingPage>
    <PageHero label="Industries" title={<HeadingText accent="during a visit?">What do customers notice</HeadingText>} lead={description} />
    <section className="lp-container industries-section" aria-label="Explore industries">
      <div className="industry-grid">{industrySolutions.map(industry =>
        <Link className="industry-card" href={'/industries/' + industry.slug} key={industry.slug}>
          <div className="industry-card-heading">
            <h2>{industry.icon && <NavItemIcon name={industry.icon} />}<HeadingText>{industry.name}</HeadingText></h2>
            <ArrowIcon diagonal />
          </div>
          <p>{industry.headline.join(' ')}.</p>
        </Link>
      )}</div>
    </section>
    <ClosingDemo />
  </MarketingPage>
}
