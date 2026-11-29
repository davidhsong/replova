'use client'

import { useState } from 'react'
import {
  rankPlacements,
  type Comparison,
  type Contribution,
  type Product,
} from '@/lib/pilot/placements'
import styles from './PlacementReport.module.css'

export default function PlacementReport({
  data,
  branch,
  dates,
  inbox,
  children,
}: {
  data: Contribution[]
  branch: string
  dates: string
  inbox?: string
  children?: React.ReactNode
}) {
  const [view, setView] = useState<Comparison>('placement')
  const [kind, setKind] = useState<Product | 'All'>('All')
  const [all, setAll] = useState(false)
  const { rows, message, total, unknown } = rankPlacements(data, view, kind)
  const ranked = rows.filter((row) => row.id)
  const shown = all ? [...ranked] : ranked.slice(0, 5)
  const unidentified = rows.find((row) => !row.id)
  if (unidentified) shown.push(unidentified)
  const scale = Math.max(1, rows[0]?.n ?? 0)
  return (
    <section className={styles.report} id="placements" aria-label="Feedback by placement">
      <h2>Feedback by placement</h2>
      <p>
        {branch} · {dates}
      </p>
      {children}
      <div className={styles.controls}>
        <div role="group" aria-label="Compare submissions">
          {(['placement', 'device', 'product'] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={view === key}
              onClick={() => {
                setView(key)
                setAll(false)
              }}
            >
              By {key}
            </button>
          ))}
        </div>
        {view !== 'product' && (
          <label>
            Product{' '}
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as Product | 'All')
                setAll(false)
              }}
            >
              <option value="All">All products</option>
              <option>Dot</option>
              <option>Tap</option>
            </select>
          </label>
        )}
      </div>
      <p aria-live="polite">
        <strong>{message}</strong>
      </p>
      <p>
        {total} {total === 1 ? 'submission' : 'submissions'}
        {unknown > 0 && ' · ' + unknown + ' with unknown ' + view}
      </p>
      <ul className={styles.rows}>
        {shown.map((row) => {
          const first = row.parts[0]
          const parts =
            view === 'product'
              ? []
              : rankPlacements(row.parts, view === 'device' ? 'placement' : 'device').rows
          const label = (
            <>
              <b>{row.label}</b>
              {view === 'product' && row.id && (
                <small>
                  {row.devices.size} {row.devices.size === 1 ? 'device' : 'devices'} deployed
                </small>
              )}
              {view === 'device' && row.id && (
                <small>
                  {first?.product ?? 'Unknown product'} ·{' '}
                  {parts.map((p) => p.label).join(', ') || 'Unknown placement'}
                </small>
              )}
            </>
          )
          return (
            <li key={row.id ?? 'unknown'}>
              <div className={styles.line}>
                <span>
                  {view === 'device' && inbox && row.id ? (
                    <a href={inbox + '&source=' + row.id + '#evidence'}>{label}</a>
                  ) : (
                    label
                  )}
                </span>
                <b>{row.n}</b>
              </div>
              <div className={styles.track} aria-hidden="true">
                <i style={{ width: (100 * row.n) / scale + '%' }} />
              </div>
              {parts.length > 0 && (view === 'placement' || parts.length > 1) && (
                <details>
                  <summary
                    aria-label={
                      (view === 'placement'
                        ? 'Device contributions for '
                        : 'Responses by placement for ') + row.label
                    }
                  >
                    {view === 'placement' ? 'Device contributions' : 'Responses by placement'}
                  </summary>
                  <ul>
                    {parts.map((p) => (
                      <li key={p.id ?? 'unknown'}>
                        {p.label} · {p.n}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          )
        })}
      </ul>
      {ranked.length > 5 && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : 'Show all'}
        </button>
      )}
    </section>
  )
}
