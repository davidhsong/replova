import Link from 'next/link'
import { Card, styles } from './ViewParts'
import { Chart, chartPeriods, Legend } from './Charts'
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
    <summary>{estimates.length} demo {estimates.length === 1 ? 'response' : 'responses'}</summary>
    <ul aria-label="Historical demo responses">
      {estimates.map(review => <li key={review.feedback_id}>
        <Link className={styles.textLink} href={dashboardUrl('/dashboard/feedback', {
          location: review.location_id, range: 'all', entry: review.feedback_id,
        })} prefetch={false}>{review.review_date} · {review.rating} / 5</Link>
        <small>{basisLabels[review.basis]}</small>
      </li>)}
    </ul>
  </details>
}

export function DeviceDemoTrend({ estimates, start, end }: { estimates: DeviceEstimate[]; start?: string; end?: string }) {
  const selected = estimates.filter(row => (!start || row.review_date >= start) && (!end || row.review_date <= end))
  if (!selected.length) return null
  const dates = selected.map(row => row.review_date).sort()
  const from = start ?? dates[0]
  const through = end ?? dates[dates.length - 1]
  const days = (Date.parse(through) - Date.parse(from)) / 86400000 + 1
  const { columns, index, interval } = chartPeriods(from, days)
  const byDevice = [...Map.groupBy(selected, row => row.device_id).values()]
    .sort((a, b) => b.length - a.length || (a[0].device_name ?? '').localeCompare(b[0].device_name ?? ''))
  const groups = byDevice.length > 5 ? [...byDevice.slice(0, 4), byDevice.slice(4).flat()] : byDevice
  const series = groups.map((rows, i) => {
    const values = columns.map(() => 0)
    for (const row of rows) values[index(row.review_date)]++
    return { name: byDevice.length > 5 && i === 4 ? 'Other devices' : rows[0].device_name || 'Device', values }
  })
  return <Card title="Demo feedback by device"
    description={`${selected.length} demo responses · ${!start && !end ? 'All dates · ' : ''}${interval === 1 ? 'Daily counts' : `Counts per ${interval}-day interval`}. Placement assignments are simulated.`}>
    <Chart mode="devices" columns={columns} series={series} label="Demo feedback by device over time" />
    <Legend mode="devices" labels={series.map(device => device.name)} />
  </Card>
}
