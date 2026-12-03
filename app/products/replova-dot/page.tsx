import { ProductPage } from '@/components/marketing/ProductPage'
import { createPageMetadata } from '@/lib/seo'
import photo from './replova-dot-display.png'

const description = 'a surface-mounted nfc tag for tables, counters and walls. customers tap their phone to share anonymous feedback with your business in replova core.'
export const metadata = createPageMetadata({ tabTitle: 'Dot', title: 'Replova Dot · Flat NFC feedback tag', description, path: '/products/replova-dot' })

export default function ReplovaDotPage() {
  return <ProductPage name="Replova Dot" description={description}
    photo={{ src: photo, alt: 'Navy Replova Dot sticker with a white contactless symbol and the words “How was your visit?” and “Tap phone to leave feedback”.' }}
    sectionTitle="How Dot works"
    firstStep={['tap the dot', 'hold a phone near the tap symbol on the dot attached to a table, counter or wall.']} />
}
