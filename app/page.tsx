import Image from 'next/image'
import Link from 'next/link'
import type { Metadata } from 'next'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { ArrowIcon, MarketingFooter, MarketingHeader } from '@/components/MarketingChrome'
import { DemoCta } from '@/components/marketing/IndustryBooking'
import { LiveDashboardDemo } from '@/components/marketing/LiveDashboardDemo'
import { HomeFaq } from '@/components/marketing/HomeFaq'
import { ProductShowcase } from '@/components/marketing/ProductShowcase'
import { HomeStories } from '@/components/marketing/HomeStories'
import { NavItemIcon } from '@/components/marketing/NavItemIcon'
import tea from './industries/[slug]/Replova-Dot-Boba-Shop.png'
import lobby from './industries/[slug]/Replova-Tap-Multifamily.png'
import tap from './products/replova-tap/replova-tap-display.png'
import { createPageMetadata, SITE_TITLE, SITE_URL, BRAND_ORIGIN, SITE_DESCRIPTION } from '@/lib/seo'

export const metadata: Metadata = createPageMetadata({
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  path: '/',
  absoluteTitle: true,
})

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      sameAs: ['https://www.linkedin.com/company/replova/', 'https://x.com/Replova'],
      name: 'Replova',
      url: `${SITE_URL}/`,
      logo: {
        '@type': 'ImageObject',
        url: `${BRAND_ORIGIN}/brand/social/logo-social.png?v=arrow2`,
        width: 1024,
        height: 1024,
      },
      description: SITE_DESCRIPTION,
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: 'Replova',
      description: SITE_DESCRIPTION,
      publisher: { '@id': `${SITE_URL}/#organization` },
      inLanguage: 'en-US',
    },
  ],
}

const demonstrations = [
  ['The customer visit', 'Follow a customer visit', '/products/replova-dot', '/tap-showcase/tap.png'],
  ['The workspace', 'Explore the command center', '/dashboard-preview', '/workspace-showcase/command-center.webp'],
  ['The device', 'See how Replova Tap works', '/products/replova-tap#how-it-works', tap],
] as const

export default function Home() {
  return <div className="editorial-home">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }} />
    <MarketingHeader tapHome />
    <main id="main-content">
      <section className="home-opening">
        <div className="editorial-wrap">
          <div className="opening-copy">
            <EditorialTitle level={1} lead="Turn feedback into" accent="repeat business." />
            <div><p>Replova collects customer feedback with a simple tap and uses AI to identify problems, take action and improve the customer experience.</p><DemoCta /></div>
          </div>
          <figure className="workspace-window"><figcaption><span>Replova Command Center</span><span>Demonstration data</span></figcaption>
            <LiveDashboardDemo />
          </figure>
        </div>
      </section>

      <section id="platform" className="editorial-wrap home-section">
        <div className="section-pair"><EditorialTitle lead="One platform for" accent="customer experience." />
          <p>Connect customer feedback, business knowledge and intelligent workflows to resolve problems before they cost you repeat business.</p></div>
        <div className="audience-panels">
          <article><Image src={tea} sizes="(max-width: 700px) 92vw, 46vw" alt="Replova Dot beside a drink on a shop table" />
            <h3>For individual businesses</h3><p>Hear what customers experience firsthand. Find the recurring problem, read the comments behind it and track a fix in one workspace.</p></article>
          <article><Image src={lobby} sizes="(max-width: 700px) 92vw, 46vw" alt="Replova Tap on a reception counter" />
            <h3>For multi-location businesses</h3><p>Compare experiences across locations, then narrow the view to one team, one device or one recurring concern.</p></article>
        </div>
      </section>

      <section className="home-ai" id="replova-ai"><div className="editorial-wrap ai-composition">
        <div><EditorialTitle lead="Introducing" accent="Replova AI." /><p>Find recurring concerns in customer feedback. See the evidence, decide what needs to change and track the actions your team approves.</p>
          <Link href="/products/replova-core" className="editorial-link">Explore Replova AI <ArrowIcon /></Link></div>
        <div className="workflow-paper"><header><NavItemIcon name="guide" /><strong>Pickup handoff</strong><small>Illustrative playbook</small></header>
          <ol><li><strong>Read the customer feedback</strong><p>Several visitors describe waiting beside the pickup shelves.</p></li>
          <li><strong>Investigate a possible cause</strong><p>Check whether the shelf labels match the handoff procedure.</p></li>
          <li><strong>Review a corrective action</strong><p>The owner can assign a labeling change and compare later feedback.</p></li></ol></div>
      </div></section>

      <section className="editorial-wrap home-section"><EditorialTitle lead="Intelligence built" accent="for your business." /><ProductShowcase /></section>
      <section className="home-stories"><div className="editorial-wrap home-section"><div className="section-pair"><EditorialTitle lead="Customer feedback" accent="in practice." />
        <p>Illustrative use cases from three kinds of businesses.</p></div><HomeStories /></div></section>

      <section className="editorial-wrap home-section"><EditorialTitle lead="See Replova" accent="in action." />
        <div className="demo-shelf">{demonstrations.map(([section, name, href, photo]) => <Link key={href} href={href}>
          <div>{section === 'The device' ?
            <div className="tap-demo-images">
              <Image src={photo} width={256} height={256} sizes="(max-width: 700px) 40vw, 16vw" alt="Replova Tap freestanding sign" />
              <Image src="/tap-showcase/tap-mobile.png" width={108} height={220} sizes="(max-width: 700px) 23vw, 10vw" alt="Replova’s mobile feedback form" />
            </div> :
            <Image src={photo} width={580} height={340} sizes="(max-width: 700px) 76vw, 30vw" alt="" />}
          </div>
          <small>{section}</small><h3>{name} <ArrowIcon diagonal /></h3></Link>)}</div>
      </section>
      <section className="measure-section"><div className="editorial-wrap home-section">
        <div className="section-pair"><EditorialTitle lead="From feedback to" accent="measurable improvement." />
          <p>Choose a date range and compare it with the previous period. Each change can be traced back to the responses behind it.</p></div>
        <div className="measure-grid">{[['Customer satisfaction','Average rating and share of four- and five-star visits.'],['Issue frequency','How often a concern appears in customer responses.'],['Corrective actions','Assigned steps, approval status and owner verification.']].map(([title, detail]) => <article key={title}><h3>{title}</h3><p>{detail}</p></article>)}</div>
        <Link className="editorial-link" href="/resources/customer-review-research">Read the published research <ArrowIcon /></Link>
      </div></section>
      <section className="editorial-wrap home-section privacy-layout"><EditorialTitle lead="Built around" accent="privacy and control." />
        <dl>{[['Anonymous feedback','Visitors can leave a rating and an optional comment without creating an account.'],['Workspace access','Team views are scoped to the authorized workspace and its locations.'],['Approval and history','Supported provider workflows record authorization, activity and owner verification.']].map(([title, body]) => <div key={title}><dt>{title}</dt><dd>{body}</dd></div>)}</dl>
      </section>
      <HomeFaq />
      <section className="home-close"><div className="editorial-wrap section-pair">
        <EditorialTitle lead="Build a business" accent="customers return to." />
        <div><p>Understand what matters to your customers and turn their feedback into meaningful improvements.</p><DemoCta /></div>
      </div></section>
    </main>
    <MarketingFooter tapHome />
  </div>
}
