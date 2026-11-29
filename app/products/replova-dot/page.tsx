import { ProductPage } from '@/components/marketing/ProductPage'
import { createPageMetadata } from '@/lib/seo'
import photo from './replova-dot.png'

const description = 'A flat NFC tag for tables, counters, and walls. Guests tap it with their phone to send feedback privately to your team.'
export const metadata = createPageMetadata({ tabTitle: 'Dot', title: 'Replova Dot · Flat NFC feedback tag', description, path: '/products/replova-dot' })

export default function ReplovaDotPage() {
  return <ProductPage name="Replova Dot" description={description}
    photo={{ src: photo, alt: 'Round navy Replova Dot decal lying flat on a pale tabletop, with a white contactless symbol and tap instructions.' }}
    sectionTitle="How Dot works"
    firstStep={['Tap the Dot', 'Hold a phone near the tap symbol on the Dot attached to a table, counter, or wall.']} />
}
