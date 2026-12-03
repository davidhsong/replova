'use client'

import { useState, type CSSProperties, type PointerEvent } from 'react'
import { curvedPath } from './Charts'
import styles from './WorkspaceViews.module.css'

const width = 240
const height = 32
const padding = 3

export function Sparkline({ name, values, maximum, periods, unit }: {
  name: string; values: number[]; maximum: number; periods: string[]; unit: 'mention' | 'response'
}) {
  const [point, setPoint] = useState<number | null>(null)
  const [cursor, setCursor] = useState(0)
  const last = values.length - 1
  const x = (index: number) => last ? padding + (width - 2 * padding) * index / last : width / 2
  const y = (value: number) => height - padding - (height - 2 * padding) * value / maximum
  const describe = (index: number) => `${values[index]} ${unit}${values[index] === 1 ? '' : 's'}`
  const select = (index: number) => { setCursor(index); setPoint(index) }
  const pointFromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const position = (event.clientX - bounds.left) / bounds.width * width
    select(Math.max(0, Math.min(last, Math.round((position - padding) / (width - 2 * padding) * last))))
  }

  return <div className={styles.sparkline} role={last ? 'slider' : 'img'} tabIndex={last ? 0 : undefined}
    aria-label={last ? `${name} over time` : `${name}, ${periods[0]}, ${describe(0)}`}
    aria-valuemin={last ? 1 : undefined} aria-valuemax={last ? last + 1 : undefined}
    aria-valuenow={last ? cursor + 1 : undefined} aria-valuetext={last ? `${periods[cursor]}, ${describe(cursor)}` : undefined}
    onFocus={() => setPoint(cursor)} onBlur={() => setPoint(null)}
    onPointerMove={event => { if (event.pointerType === 'mouse') pointFromPointer(event) }}
    onPointerDown={pointFromPointer} onPointerLeave={event => { if (event.pointerType === 'mouse') setPoint(null) }}
    onKeyDown={event => {
      if (event.key === 'Escape') { setPoint(null); return }
      const steps: Record<string, number> = { ArrowLeft: cursor - 1, ArrowDown: cursor - 1, ArrowRight: cursor + 1, ArrowUp: cursor + 1, Home: 0, End: last }
      if (!(event.key in steps)) return
      event.preventDefault()
      select(Math.max(0, Math.min(last, steps[event.key])))
    }}>
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" x2={width} y1={y(0)} y2={y(0)} className={styles.sparkBaseline} vectorEffect="non-scaling-stroke" />
      <path d={curvedPath(values, x, y)} className={styles.sparkPath} vectorEffect="non-scaling-stroke" />
      {!last && <circle cx={x(0)} cy={y(values[0])} r="1.7" className={styles.sparkDot} />}
      {point !== null && <>
        <line x1={x(point)} x2={x(point)} y1="0" y2={height} className={styles.sparkGuide} vectorEffect="non-scaling-stroke" />
        <circle cx={x(point)} cy={y(values[point])} r="2" className={styles.sparkDot} />
      </>}
    </svg>
    {point !== null && <span className={styles.sparkTooltip} aria-hidden="true"
      style={{ '--spark-point': `${100 * x(point) / width}%` } as CSSProperties}>
      <strong>{describe(point)}</strong><span>{periods[point]}</span>
    </span>}
  </div>
}
