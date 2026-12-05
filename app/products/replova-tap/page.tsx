import { ProductPage } from '@/components/marketing/ProductPage'
import { createPageMetadata } from '@/lib/seo'
import photo from './replova-tap-display.png'

const description = 'A freestanding NFC sign for checkouts and front desks. Customers tap their phone to share anonymous feedback with your business in Replova Core.'
export const metadata = createPageMetadata({ tabTitle: 'Tap', title: 'Replova Tap · Freestanding feedback sign', description, path: '/products/replova-tap' })

export default function ReplovaTapPage() {
  return <ProductPage name="Tap" description={description}
    photo={{ src: photo, alt: 'Upright rectangular navy Replova Tap sign in its silver stand, with a white contactless symbol and feedback instructions.' }}
    firstStep={['Tap the placard', 'Hold a phone near the tap symbol on the freestanding Replova Tap.']} />
}
