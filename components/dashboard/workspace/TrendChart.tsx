'use client'

import { useId, useState, type ReactNode } from 'react'
import { Chart, type Column, type Series } from './Charts'
import styles from './WorkspaceViews.module.css'

const colors = [
  '#235784', '#187665', '#a53b5c', '#a15e1e', '#6750a0', '#237895', '#687a24', '#826352',
  '#b04728', '#4366ad', '#a64186', '#506752', '#52677c', '#8b7125', '#357654', '#8d4b41',
  '#1d5971', '#6d547d', '#925a27', '#3b72a0', '#ae4566', '#64792e', '#58458a', '#835041',
  '#266f78', '#a6464d', '#4967a2', '#6d6930', '#81557c', '#30694f',
]

export function CollapsibleChart({ title, description, children, inline }: {
  title: string; description?: string; children: ReactNode; inline?: boolean
}) {
  const [open, setOpen] = useState(true)
  const id = useId()
  return <section className={inline ? styles.inlineChart : `${styles.card} ${styles.trendCard}`} data-open={open}>
    <header className={styles.cardHeader}>
      <div>{inline ? <h3>{title}</h3> : <h2>{title}</h2>}{description && <p>{description}</p>}</div>
      <button type="button" className={styles.chartToggle} aria-label={open ? 'Hide graph' : 'Show graph'}
        title={open ? 'Hide graph' : 'Show graph'} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
      </button>
    </header>
    <div id={id} className={styles.trendCollapse} inert={!open} aria-hidden={!open}><div><div>{children}</div></div></div>
  </section>
}

export function TrendChart({ columns, series, label }: { columns: Column[]; series: Series[]; label: string }) {
  const [hidden, setHidden] = useState<string[]>([])
  const lines = series.map((line, index) => ({ ...line, color: line.color ?? colors[index % colors.length] }))
  const visible = lines.filter(line => !hidden.includes(line.id))
  return <>
    <Chart mode="devices" columns={columns} series={visible} label={label}
      seriesMax={Math.max(0, ...series.flatMap(line => line.values))} />
    <div className={styles.trendLegend} aria-label="Visible lines" role="group">
      {lines.map(line => <button key={line.id} type="button" aria-pressed={!hidden.includes(line.id)}
        onClick={() => setHidden(current => current.includes(line.id) ? current.filter(id => id !== line.id) : [...current, line.id])}>
        <i style={{ backgroundColor: line.color }} aria-hidden="true" />{line.name}
      </button>)}
      {hidden.length > 0 && <button className={styles.restoreLines} type="button" onClick={() => setHidden([])}>Show all lines</button>}
    </div>
  </>
}
