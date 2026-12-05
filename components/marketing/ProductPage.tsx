import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { DemoCta } from './IndustryBooking'
import Image, { type StaticImageData } from 'next/image'
import Link from 'next/link'
import { coreProduct } from '@/lib/marketingNavigation'
import { MarketingPage, PageHero } from './MarketingPage'
import './product.css'

type ProductPageProps = {
  name: 'Dot' | 'Tap'
  description: string
  photo: { src: StaticImageData; alt: string }
  firstStep: Step
}

type Step = readonly [title: string, body: string]
const feedbackSteps: readonly Step[] = [
  ['Share feedback', 'Open the link and leave a compliment, concern or suggestion in the phone’s browser.'],
  ['Review the feedback', 'Read what customers shared by location, find recurring issues and track fixes in Replova Core.'],
]

export function ProductPage({ name, description, photo, firstStep }: ProductPageProps) {
  const items = [firstStep, ...feedbackSteps]

  return <MarketingPage>
    <PageHero title="Replova" accent={name} lead={description} media={
      <div className="product-photo-frame">
        <Image className="product-photo" src={photo.src} alt={photo.alt}
          sizes="(max-width: 545px) 90vw, 500px" loading="eager" />
      </div>
    }>
      <DemoCta />
      <Link className="editorial-link" href="#how-it-works">How it works</Link>
    </PageHero>
    <section className="editorial-wrap editorial-body" aria-labelledby="how-it-works">
      <EditorialTitle id="how-it-works" lead={`How ${name}`} accent="works" />
      <ol role="list" className="product-steps">
        {items.map(([title, body]) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}
      </ol>
      <Link className="editorial-link" href={coreProduct[2]}>Explore Replova Core <span aria-hidden="true">↗</span></Link>
    </section>
  </MarketingPage>
}
