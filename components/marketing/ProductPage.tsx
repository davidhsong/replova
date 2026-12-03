import { HeadingText } from '@/components/HeadingText'
import { DemoCta } from './IndustryBooking'
import Image, { type StaticImageData } from 'next/image'
import Link from 'next/link'
import { coreProduct } from '@/lib/marketingNavigation'
import { MarketingPage, PageHero } from './MarketingPage'
import './product.css'

type ProductPageProps = {
  name: string
  description: string
  photo: { src: StaticImageData; alt: string }
  sectionTitle: string
  firstStep: Step
}

type Step = readonly [title: string, body: string]
const feedbackSteps: readonly Step[] = [
  ['share feedback', 'open the link and leave a compliment, concern or suggestion in the phone’s browser.'],
  ['review the feedback', 'read what customers shared by location, find recurring issues and track fixes in replova core.'],
]

export function ProductPage({ name, description, photo, sectionTitle, firstStep }: ProductPageProps) {
  const items = [firstStep, ...feedbackSteps]

  return <MarketingPage>
    <PageHero title={<HeadingText display>{name}</HeadingText>} lead={description} media={
      <div className="product-photo-frame">
        <Image className="product-photo" src={photo.src} alt={photo.alt}
          sizes="(max-width: 608px) calc(100vw - 66px), 540px" loading="eager" />
      </div>
    }>
      <DemoCta />
    </PageHero>
    <section className="lp-container story-section">
      <div className="section-intro editorial-copy"><h2 id="how-it-works"><HeadingText display>{sectionTitle}</HeadingText></h2></div>
      <ol role="list" className="product-details-list editorial-copy product-steps">
        {items.map(([title, body]) => <li key={title}><h3><HeadingText>{title}</HeadingText></h3><p>{body}</p></li>)}
      </ol>
      <p className="product-core-link"><Link href={coreProduct[2]}>explore replova core</Link></p>
    </section>
  </MarketingPage>
}
