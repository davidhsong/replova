import { ClosingDemo } from '@/components/marketing/ClosingDemo'
import { HeadingText } from '@/components/HeadingText'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { HomeFaq } from '@/components/marketing/HomeFaq'
import { ResearchProof } from '@/components/marketing/ResearchProof'
import { ExampleFrame, MarketingPage, PageHero } from '@/components/marketing/MarketingPage'
import { DemoCta, IndustryPageView } from '@/components/marketing/IndustryBooking'
import { getIndustrySolution, industrySolutions } from '@/lib/industrySolutions'
import { createPageMetadata } from '@/lib/seo'
import { industryPhotos } from './industryPhotos'

type Props = { params: Promise<{ slug: string }> }
export function generateStaticParams() { return industrySolutions.map(({ slug }) => ({ slug })) }

export async function generateMetadata({ params }: Props) {
  const industry = getIndustrySolution((await params).slug)
  if (!industry) notFound()
  return createPageMetadata({ title: 'Replova Tap for ' + industry.name, tabTitle: industry.tabLabel ?? industry.name, description: industry.lede, path: `/industries/${industry.slug}` })
}

function PlacementPhotos({ heading, intro, figures }: typeof industryPhotos[keyof typeof industryPhotos]) {
  return <section className="lp-container story-section industry-placements" aria-labelledby="placement-title">
    <div className="section-intro">
      <h2 id="placement-title"><HeadingText>{heading}</HeadingText></h2>
      {intro?.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
    </div>
    <div className="story-grid">
      {figures.map(({ photo, title, alt, caption }) => <figure key={title}>
        <Image src={photo} alt={alt} loading="lazy"
          sizes="(max-width: 809px) calc(100vw - 48px), (max-width: 900px) calc(100vw - 64px), (max-width: 1200px) calc(50vw - 38px), 562px" />
        <figcaption><h3><HeadingText>{title}</HeadingText></h3><p>{caption}</p></figcaption>
      </figure>)}
    </div>
  </section>
}

export default async function IndustryPage({ params }: Props) {
  const industry = getIndustrySolution((await params).slug)
  if (!industry) notFound()
  const { name, slug, headline, lede } = industry

  return <MarketingPage industry={slug}>
    <IndustryPageView industry={slug} />
    <PageHero label={<><Link href="/industries">Industries</Link> / {name}</>} title={<HeadingText accent={headline[1]}>{headline[0]}</HeadingText>} lead={lede}>
      <DemoCta industry={slug} />
    </PageHero>
    {'gallery' in industry ? <PlacementPhotos {...industryPhotos[industry.gallery]} /> : <section className="lp-container story-section" aria-label={name + ' feedback example'}>
      <div className="story-grid">
        <ExampleFrame><article className="visit-ui">
          <header>Private Tap feedback</header><h3><HeadingText>{industry.placement}</HeadingText></h3>
          <blockquote>“{industry.comment}”</blockquote><footer>Sample data</footer>
        </article></ExampleFrame>
        <div className="section-intro editorial-copy">
          <h2><HeadingText accent="could try">What your team</HeadingText></h2><p>{industry.action}</p>
          <Link href="/products/replova-tap#how-it-works">See how Replova Tap works →</Link>
        </div>
      </div>
    </section>}
    <ResearchProof institutions={['boba-tea-shops', 'hotels-short-stays', 'specialty-retail-stores'].includes(slug) ? ['Marketing Science', 'Medill Spiegel Research Center'] : ['REVIEWS.io', 'Pew Research Center']} />
    <HomeFaq />
    <ClosingDemo industry={slug} />
  </MarketingPage>
}
