import { DemoCta } from './IndustryBooking'
import { HeadingText } from '@/components/HeadingText'
import styles from './ClosingDemo.module.css'
import { Eyebrow } from './Eyebrow'

export function ClosingDemo({ industry }: { industry?: string }) {
  return (
    <section className={styles.closing} aria-label="See Replova in action">
      <header>
        <Eyebrow>Demo</Eyebrow>
        <h2 className={styles.title}><HeadingText display accent="in action">See Replova</HeadingText></h2>
        <DemoCta industry={industry} />
      </header>
    </section>
  )
}
