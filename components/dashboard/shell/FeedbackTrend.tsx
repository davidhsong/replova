import styles from './Overview.module.css'

export function FeedbackTrend({
  ratings,
  monthly,
}: {
  ratings: number[]
  monthly?: (number | null)[]
}) {
  if (!ratings.length)
    return (
      <div className={styles.empty}>Customer ratings will appear here after the first visit.</div>
    )
  const mean = ratings.reduce((sum, n) => sum + n, 0) / ratings.length
  const values = monthly ?? ratings
  const groups: number[][][] = []
  values.forEach((value, i) => {
    if (value === null) return
    if (!i || values[i - 1] === null) groups.push([])
    groups[groups.length - 1].push([
      values.length === 1 ? 200 : 8 + (384 * i) / (values.length - 1),
      92 - (value - 1) * 20,
    ])
  })
  const last = groups.at(-1)?.at(-1)
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ]
  return (
    <figure data-part="chart" className={styles.plot}>
      <figcaption>
        {monthly ? 'Monthly average rating' : 'Customer ratings'}{' '}
        <b>{mean.toFixed(1)} / 5 average</b>
      </figcaption>
      <svg
        viewBox={monthly ? '0 0 400 121' : '0 0 400 108'}
        role="img"
        aria-label={
          monthly
            ? months
                .map((label, i) => label + ' ' + (monthly[i]?.toFixed(1) ?? 'no ratings'))
                .join(', ') + ', out of five'
            : 'Ratings in response order: ' + ratings.join(', ') + ' out of five'
        }
      >
        <path d="M8 12H392 M8 52H392 M8 92H392" className={styles.guide} />
        {groups.map((points) => (
          <polyline
            key={points[0][0]}
            pathLength="1"
            points={points.map((pair) => pair.join(',')).join(' ')}
            className={styles.line}
          />
        ))}
        {monthly ? (
          <>
            {groups.flat().map(([x, y]) => (
              <circle key={x} cx={x} cy={y} r="3" className={styles.point} />
            ))}
            {[0, 3, 6, 9, 11].map((i) => (
              <text
                key={i}
                x={8 + (384 * i) / 11}
                y="115"
                textAnchor={i === 0 ? 'start' : i === 11 ? 'end' : 'middle'}
                fontSize="10"
                fill="#525d69"
              >
                {months[i]}
              </text>
            ))}
          </>
        ) : (
          last && <circle cx={last[0]} cy={last[1]} r="5" className={styles.point} />
        )}
      </svg>
    </figure>
  )
}

export function MetricTable({ rows }: { rows: [string, string | number][] }) {
  return (
    <table className={styles.metrics}>
      <thead>
        <tr>
          <th>Metric</th>
          <th>Value</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, value]) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td>
              <span>{value}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
