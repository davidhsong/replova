import Image from 'next/image'
import Link from 'next/link'
import { HeadingText } from '@/components/HeadingText'
import { ArrowIcon } from '@/components/MarketingChrome'
import { NavItemIcon } from './NavItemIcon'
import { coreProduct, dotProduct, tapProduct } from '@/lib/marketingNavigation'
import dot from '@/app/products/replova-dot/replova-dot-display.png'
import tap from '@/app/products/replova-tap/replova-tap-display.png'
import styles from './ProductDirection.module.css'

const devices = [
  { product: dotProduct, photo: dot, alt: 'Circular navy Replova Dot with a contactless tap symbol.', description: 'anonymous feedback from everyday surfaces.' },
  { product: tapProduct, photo: tap, alt: 'Navy Replova Tap placard standing in its silver base.', description: 'anonymous feedback at counters, front desks and other customer touchpoints.' },
]

export function ProductEcosystem() {
  return <section className={styles.section} aria-labelledby="product-lineup">
    <div className={styles.intro}>
      <p className={styles.kicker}>the product lineup</p>
      <h2 id="product-lineup"><HeadingText display accent="one place to act">two ways to collect.</HeadingText></h2>
      <p>dot and tap collect feedback. core brings it together so your team can see what repeats and track a fix.</p>
    </div>
    <div className={styles.ecosystem}>
      <div>
        <p className={styles.kicker}>physical products</p>
        <div className={styles.devices}>
          {devices.map(({ product: [name, , href], photo, alt, description }) => <Link href={href} key={href} className={styles.device}>
            <div className={styles.devicePhoto}><Image src={photo} alt={alt} sizes="(max-width: 760px) 42vw, 330px" /></div>
            <div className={styles.productName}><h3>{name}</h3><ArrowIcon diagonal /></div>
            <p>{description}</p>
          </Link>)}
        </div>
      </div>
      <div className={styles.ecosystemArrow} aria-hidden="true"><ArrowIcon /></div>
      <div className={styles.software}>
        <p className={styles.kicker}>software</p>
        <Link href={coreProduct[2]} className={styles.coreProduct}>
          <NavItemIcon name="core" className={styles.coreIcon} />
          <div className={styles.productName}><h3>{coreProduct[0]}</h3><ArrowIcon diagonal /></div>
          <p>find recurring issues and track corrective work today. connected investigations and authorized workflows are planned.</p>
        </Link>
      </div>
    </div>
  </section>
}
