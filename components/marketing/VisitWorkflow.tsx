import { HeadingText } from '@/components/HeadingText'
import Image from 'next/image'
import dot from '@/app/products/replova-dot/replova-dot.png'
import tap from '@/app/products/replova-tap/replova-tap.png'
import phoneTap from './phone-tap.webp'
import { SampleForm, IllustrativeChart } from './VisitWorkflowDemo'
import styles from './VisitWorkflow.module.css'

export function VisitWorkflow() {
  return (
    <ol className={styles.flow} aria-label="From a customer’s tap to an owner’s insight" role="list">
      <li className={styles.products}>
        {[
          { name: 'Replova Dot', photo: dot, style: styles.dot, alt: 'Round navy contactless sticker' },
          { name: 'Replova Tap', photo: tap, style: styles.tap, alt: 'Navy contactless placard on a stand' },
        ].map(({ name, photo, style, alt }) => (
          <figure key={name}>
            <Image className={style} src={photo} alt={alt} sizes="154px" />
            <figcaption>{name}</figcaption>
          </figure>
        ))}
      </li>
      <li>
        <figure className={styles.gesture}>
          <Image src={phoneTap} alt="Customer holding a phone up to the placard’s contactless symbol" />
          <figcaption>Tap your phone</figcaption>
        </figure>
      </li>
      <li><SampleForm /></li>
      <li className={styles.analysis}>
        <small>Replova AI</small>
        <h3><HeadingText>Feedback themes</HeadingText></h3>
        <p>Group similar comments to see what customers value and what needs attention.</p>
      </li>
      <li><IllustrativeChart /></li>
    </ol>
  )
}
