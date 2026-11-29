import Image, { type StaticImageData } from 'next/image'
import Link from 'next/link'
import { MarketingPage, PageHero } from './MarketingPage'
import './product.css'

type ProductPageProps = {
  name: string
  description: string
  status?: string
  photo?: { src: StaticImageData; alt: string }
  sectionTitle: string
} & ({ firstStep: Step; details?: never } | { firstStep?: never; details: readonly Step[] })

type Step = readonly [title: string, body: string]
const feedbackSteps: readonly Step[] = [
  ['Share feedback', 'Open the link and leave a compliment, concern, or suggestion in the phone’s browser.'],
  ['Review the feedback', 'Your business can read what customers shared and decide what to keep or improve.'],
]

export function ProductPage({ name, description, status, photo, sectionTitle, firstStep, details }: ProductPageProps) {
  const List = firstStep ? 'ol' : 'ul'
  const items = firstStep ? [firstStep, ...feedbackSteps] : details

  return <MarketingPage>
    <PageHero title={name} lead={description} status={status} media={photo && (
      <div className="product-photo-frame">
        <Image className="product-photo" src={photo.src} alt={photo.alt}
          sizes="(max-width: 608px) calc(100vw - 66px), 540px" loading="eager" />
      </div>
    )}>
      <Link className="btn btn-primary btn-lg" href="/demo">Request a demo</Link>
    </PageHero>
    <section className="lp-container story-section">
      <div className="section-intro editorial-copy"><h2 id={firstStep ? 'how-it-works' : undefined}>{sectionTitle}</h2></div>
      <List role="list" className={`product-details-list editorial-copy${firstStep ? ' product-steps' : ''}`}>
        {items.map(([title, body]) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}
      </List>
    </section>
  </MarketingPage>
}
