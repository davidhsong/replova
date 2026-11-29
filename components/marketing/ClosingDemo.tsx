import { DemoCta } from './IndustryBooking'
import { Eyebrow } from './Eyebrow'

export function ClosingDemo({ industry }: { industry?: string }) {
  return (
    <section className="final-cta">
      <header className="section-intro">
        <Eyebrow>Demo</Eyebrow>
        <h2 className="split-heading split-inline"><span>See Replova</span>{' '}<span>in action</span></h2>
        <DemoCta industry={industry} />
      </header>
    </section>
  )
}
