import { DashboardPanelLink } from '@/components/dashboard/shell/DashboardNavigation'
import css from './DeviceFeedbackBars.module.css'

export type DeviceFeedbackRow = {
  id: string
  name: string
  location: string
  count: number
  estimate: number
  href: string
}

export function DeviceFeedbackBars({ rows, period }: { rows: DeviceFeedbackRow[]; period: string }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  const estimated = rows.reduce((sum, row) => sum + row.estimate, 0)
  const peak = rows.reduce((max, row) => Math.max(max, row.count + row.estimate), 1)
  return (
    <section className={css.chart} aria-labelledby="device-feedback-heading">
      <header className={css.header}>
        <div>
          <h2 id="device-feedback-heading">Feedback by device</h2>
          <p>{period} · Verified device submissions</p>
        </div>
        <div className={css.total}><strong>{total.toLocaleString()}</strong><span>Verified responses</span></div>
      </header>
      {rows.length ? (
        <ul className={css.rows} aria-label="Device feedback ranking">
          {rows.map(({ id, name, location, count, estimate, href }) => (
            <li key={id}>
              <DashboardPanelLink href={href} className={css.row}>
                <span className={css.label}><strong>{name}</strong><small>{location}</small></span>
                <span className={css.track} aria-hidden="true">
                  <span className={css.bar} style={{ width: (count / peak) * 100 + '%' }} />
                  {estimate > 0 && <span className={css.estimatedBar} style={{ width: (estimate / peak) * 100 + '%' }} />}
                </span>
                <span className={css.count}>
                  {count.toLocaleString()}<span className={css.unit}> {count === 1 ? 'response' : 'responses'}</span>
                  {estimate > 0 && <small className={css.estimate}>+{estimate.toLocaleString()} demo estimate{estimate === 1 ? '' : 's'}</small>}
                </span>
              </DashboardPanelLink>
            </li>
          ))}
        </ul>
      ) : <p className={css.empty}>No devices match these filters.</p>}
      {estimated > 0 && <footer className={css.legend}>
        <span>Verified submissions</span><span>Historical demo estimates</span>
      </footer>}
    </section>
  )
}
