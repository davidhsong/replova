'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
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
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null)
  useEffect(() => {
    const clear = () => setHover(null)
    window.addEventListener('scroll', clear, true)
    window.addEventListener('resize', clear)
    return () => {
      window.removeEventListener('scroll', clear, true)
      window.removeEventListener('resize', clear)
    }
  }, [])
  function highlight(id: string, element: Element) {
    const box = element.getBoundingClientRect()
    const margin = Math.min(120, window.innerWidth / 2)
    setHover({ id, x: Math.max(margin, Math.min(window.innerWidth - margin, box.left + box.width / 2)), y: box.top })
  }
  const hovered = hover && rows.find(row => row.id === hover.id)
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
              <DashboardPanelLink href={href} className={css.row} data-highlight={hover?.id === id}
                onFocus={event => {
                  if (!event.currentTarget.matches(':focus-visible')) return
                  const fill = event.currentTarget.querySelector(`.${count ? css.bar : estimate ? css.estimatedBar : css.track}`)
                  if (fill) highlight(id, fill)
                }} onBlur={() => setHover(null)}>
                <span className={css.label}><strong>{name}</strong><small>{location}</small></span>
                <span className={css.track} aria-hidden="true">
                  <span className={css.bar} style={{ width: (count / peak) * 100 + '%' }}
                    onPointerEnter={event => highlight(id, event.currentTarget)} onPointerLeave={() => setHover(null)} />
                  {estimate > 0 && <span className={css.estimatedBar} style={{ width: (estimate / peak) * 100 + '%' }}
                    onPointerEnter={event => highlight(id, event.currentTarget)} onPointerLeave={() => setHover(null)} />}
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
      {hover && hovered && createPortal(<div className={css.tooltip} style={{ left: hover.x, top: hover.y }}
        data-below={hover.y < 110} aria-hidden="true">
        <strong>{hovered.name}</strong>
        <span>{hovered.location} · {period}</span>
        <span>{hovered.count.toLocaleString()} verified {hovered.count === 1 ? 'response' : 'responses'}</span>
        {hovered.estimate > 0 && <span>{hovered.estimate.toLocaleString()} historical demo {hovered.estimate === 1 ? 'estimate' : 'estimates'}</span>}
      </div>, document.body)}
    </section>
  )
}
