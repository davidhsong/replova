import { ProductPage } from '@/components/marketing/ProductPage'
import { createPageMetadata } from '@/lib/seo'
import photo from './replova-tap-display.png'

const description = 'a freestanding nfc sign for checkouts and front desks. customers tap their phone to share anonymous feedback with your business in replova core.'
export const metadata = createPageMetadata({ tabTitle: 'Tap', title: 'Replova Tap · Freestanding feedback sign', description, path: '/products/replova-tap' })

export default function ReplovaTapPage() {
  return <ProductPage name="Replova Tap" description={description}
    photo={{ src: photo, alt: 'Upright rectangular navy Replova Tap sign in its silver stand, with a white contactless symbol and feedback instructions.' }}
    sectionTitle="How Tap works"
    firstStep={['tap the placard', 'hold a phone near the tap symbol on the freestanding replova tap.']} />
}
