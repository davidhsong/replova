import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { TapFilm } from '@/components/marketing/TapFilm'
import { HomeFaq } from '@/components/marketing/HomeFaq'
import { ResearchProof } from '@/components/marketing/ResearchProof'
import { ExampleFrame, MarketingPage, PageHero } from '@/components/marketing/MarketingPage'
import { IndustryDemoLink, IndustryPageView } from '@/components/marketing/IndustryBooking'
import { getIndustrySolution, industrySolutions } from '@/lib/industrySolutions'
import { createPageMetadata } from '@/lib/seo'
import dotPhoto from './replova_dot_hotel_display.png'
import tapPhoto from './replova_tap_hotel_display.png'

type Props = { params: Promise<{ slug: string }> }
export function generateStaticParams() { return industrySolutions.map(({ slug }) => ({ slug })) }

export async function generateMetadata({ params }: Props) {
  const industry = getIndustrySolution((await params).slug)
  if (!industry) notFound()
  return createPageMetadata({ title: 'Replova Tap for ' + industry.name, description: industry.lede, path: `/industries/${industry.slug}` })
}

function GuestRoom() {
  const figures = [
    { photo: dotPhoto, title: 'Replova Dot · Room entry', alt: 'Round Replova Dot mounted beside the light switch at a hotel room entrance.', caption: 'A four-inch disc beside the light switch gives guests a place to tap on their way in or out.' },
    { photo: tapPhoto, title: 'Replova Tap · Bedside', alt: 'Replova Tap placard on the nightstand between two hotel beds.', caption: 'A 5 × 7-inch placard on the nightstand lets guests leave feedback while they settle in.' },
  ]

  return <section className="lp-container story-section guest-room" aria-labelledby="guest-room-title">
    <div className="section-intro">
      <h2 id="guest-room-title">In the guest room</h2>
      <p>Alongside your surveys and front desk conversations, Dot and Tap give guests a place to share a detail during their stay. Each NFC tag stores a link configured for your property. Guests tap with a compatible phone, open the link in their browser and send a rating with an optional comment. No app download or guest account is required.</p>
      <p>Submissions go to your property’s Replova inbox. Your team can read what guests wrote before deciding what to raise with housekeeping or add to the maintenance list.</p>
    </div>
    <div className="story-grid">
      {figures.map(({ photo, title, alt, caption }) => <figure key={title}>
        <Image src={photo} alt={alt} sizes="(max-width: 900px) 100vw, (max-width: 1200px) 50vw, 600px" />
        <figcaption><h3>{title}</h3><p>{caption}</p></figcaption>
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
    <PageHero label={<><Link href="/industries">Industries</Link> / {name}</>} title={headline} lead={lede}>
      <IndustryDemoLink industry={slug} className="btn btn-primary btn-lg">Request a demo</IndustryDemoLink>
    </PageHero>
    {'layout' in industry ? <GuestRoom /> : <section className="lp-container story-section" aria-label={name + ' feedback example'}>
      <div className="story-grid">
        <ExampleFrame><article className="visit-ui">
          <header>Private Tap feedback</header><h3>{industry.placement}</h3>
          <blockquote>“{industry.comment}”</blockquote><footer>Sample data</footer>
        </article></ExampleFrame>
        <div className="section-intro editorial-copy">
          <h2>What your team could try</h2><p>{industry.action}</p>
          <Link href="/products/replova-tap#how-it-works">See how Replova Tap works →</Link>
        </div>
      </div>
    </section>}
    {slug === 'boba-tea-shops' && <TapFilm />}
    <ResearchProof institutions={['boba-tea-shops', 'hotels-short-stays', 'specialty-retail-stores'].includes(slug) ? ['Marketing Science', 'Medill Spiegel Research Center'] : ['REVIEWS.io', 'Pew Research Center']} />
    <HomeFaq />
  </MarketingPage>
}
