import { DemoCta } from './IndustryBooking'
import { EditorialTitle } from '@/components/brand/EditorialTitle'

export function ClosingDemo({ industry }: { industry?: string }) {
  return (
    <section className="home-close" aria-labelledby="closing-demo-title">
      <div className="editorial-wrap section-pair">
        <EditorialTitle id="closing-demo-title" lead="See Replova" accent="in action." />
        <DemoCta industry={industry} />
      </div>
    </section>
  )
}
