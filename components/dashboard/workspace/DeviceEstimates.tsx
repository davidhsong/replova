import Link from 'next/link'
import { styles } from './ViewParts'
import { dashboardUrl } from '@/lib/workspaceFeedback'

const basisLabels = {
  ordering: 'Ordering or pickup mentioned',
  seating: 'Seating mentioned',
  mixed: 'Ordering and seating mentioned',
  traffic_assumption: 'No placement clue in review',
}

export type DeviceEstimate = {
  feedback_id: string
  location_id: string
  device_id: string
  device_name: string | null
  review_date: string
  rating: number
  basis: keyof typeof basisLabels
}

export function DeviceEstimateDetails({ estimates }: { estimates: DeviceEstimate[] }) {
  if (!estimates.length) return null
  return <details className={styles.deviceEstimate}>
    <summary>{estimates.length} estimated Yelp {estimates.length === 1 ? 'review' : 'reviews'}</summary>
    <ul aria-label="Estimated Yelp reviews">
      {estimates.map(review => <li key={review.feedback_id}>
        <Link className={styles.textLink} href={dashboardUrl('/dashboard/feedback', {
          location: review.location_id, range: 'all', entry: review.feedback_id,
        })} prefetch={false}>{review.review_date} · {review.rating} / 5</Link>
        <small>{basisLabels[review.basis]}</small>
      </li>)}
    </ul>
  </details>
}
