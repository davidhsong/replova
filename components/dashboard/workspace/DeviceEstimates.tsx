import Link from 'next/link'
import { Card, styles } from './ViewParts'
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

export function DeviceEstimates({ estimates }: { estimates: DeviceEstimate[] }) {
  if (!estimates.length) return null
  const byDevice = Map.groupBy(estimates, estimate => estimate.device_id)

  return <Card title="Estimated placements for Yelp reviews"
    description="Private demo estimates across all review dates. Published dates are shown below. Device use and visit times are unknown.">
    <div className={styles.stack}>
      {[...byDevice.values()].map(reviews => (
        <details className={styles.inset} key={reviews[0].device_id}>
          <summary><strong>{reviews[0].device_name || 'Device'}</strong> · {reviews.length} estimated {reviews.length === 1 ? 'review' : 'reviews'}</summary>
          <table className={styles.table}>
            <thead><tr><th>Published</th><th>Rating</th><th>Placement clue</th></tr></thead>
            <tbody>{reviews.map(review => <tr key={review.feedback_id}>
              <td><Link className={styles.textLink} href={dashboardUrl('/dashboard/feedback', {
                location: review.location_id, range: 'all', entry: review.feedback_id,
              })}>{review.review_date}</Link></td>
              <td>{review.rating} / 5</td>
              <td>{basisLabels[review.basis]}</td>
            </tr>)}</tbody>
          </table>
        </details>
      ))}
    </div>
  </Card>
}
