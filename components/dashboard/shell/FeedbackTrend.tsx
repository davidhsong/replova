import styles from './Overview.module.css'

export function FeedbackTrend({ ratings }: { ratings: number[] }) {
  if (!ratings.length) return <div className={styles.empty}>Customer ratings will appear here after the first visit.</div>
  const mean = ratings.reduce((sum, n) => sum + n, 0) / ratings.length
  const points = ratings.map((n, i) => [ratings.length === 1 ? 200 : 8 + 384 * i / (ratings.length - 1), 92 - (n - 1) * 20])
  const last = points[points.length - 1]
  return <figure data-part="chart" className={styles.plot}>
    <figcaption>Customer ratings <b>{mean.toFixed(1)} / 5 average</b></figcaption>
    <svg viewBox="0 0 400 108" role="img" aria-label={`Ratings in response order: ${ratings.join(', ')} out of five`}>
      <path d="M8 12H392 M8 52H392 M8 92H392" className={styles.guide}/>
      <polyline pathLength="1" points={points.map(pair => pair.join(',')).join(' ')} className={styles.line}/>
      <circle cx={last[0]} cy={last[1]} r="5" className={styles.point}/>
    </svg>
  </figure>
}

export function MetricTable({ rows }: { rows: [string, string | number][] }) {
  return <table className={styles.metrics}><thead><tr><th>Metric</th><th>Value</th></tr></thead>
    <tbody>{rows.map(([name, value]) => <tr key={name}><th scope="row">{name}</th><td><span>{value}</span></td></tr>)}</tbody>
  </table>
}
