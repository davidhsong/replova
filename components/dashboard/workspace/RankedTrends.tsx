import type { ReactNode } from 'react'
import type { Column } from './Charts'
import { Sparkline } from './Sparkline'
import styles from './WorkspaceViews.module.css'

type TrendRow = { id: string; name: string; values: number[]; link?: ReactNode; note?: string; total: number }
type Trend = Omit<TrendRow, 'total'>

const visibleRows = 5
const axisFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const yearFormat = new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' })
const periodFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const countFormat = new Intl.NumberFormat('en-US')

export function RankedTrends({ columns, series, kind }: { columns: (Column & { day: string })[]; series: Trend[]; kind: 'theme' | 'device' }) {
  const unit = kind === 'theme' ? 'mention' : 'response'
  const ranked = series.map(row => ({ ...row, total: row.values.reduce((sum, count) => sum + count, 0) }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
  const maximum = ranked.reduce((peak, row) => row.values.reduce((value, count) => Math.max(value, count), peak), 1)
  const firstDay = columns[0].day
  const lastColumn = columns[columns.length - 1]
  const lastDay = lastColumn.through ?? lastColumn.day
  const axis = firstDay.slice(0, 4) === lastDay.slice(0, 4) ? axisFormat : yearFormat
  const periods = columns.map(({ day, through }) => periodFormat.formatRange(new Date(day), new Date(through ?? day)))
  const rest = ranked.slice(visibleRows)
  const renderRows = (rows: TrendRow[]) => <ul className={styles.rankedRows}>{rows.map(row =>
    <li key={row.id} className={styles.rankedRow}>
      <div className={styles.rankedTitle}><strong>{row.link ?? row.name}</strong>{row.note && <small>{row.note}</small>}</div>
      <Sparkline key={firstDay + lastDay} name={row.name} values={row.values} maximum={maximum} periods={periods} unit={unit} />
      <div className={styles.rankedCount}><strong>{countFormat.format(row.total)}</strong><small>{unit}{row.total === 1 ? '' : 's'}</small></div>
    </li>)}</ul>

  return <div className={styles.rankedTrends}>
    <div className={styles.rankedAxis}>
      <span>{kind === 'theme' ? 'Theme' : 'Device'}</span>
      <span><time dateTime={firstDay}>{axis.format(new Date(firstDay))}</time>{firstDay !== lastDay && <time dateTime={lastDay}>{axis.format(new Date(lastDay))}</time>}</span>
      <span>Total</span>
    </div>
    {renderRows(ranked.slice(0, visibleRows))}
    {rest.length > 0 && <details className={styles.rankedMore}>
      <summary><span>Show {rest.length} more {kind}{rest.length === 1 ? '' : 's'}</span><span>Show fewer {kind}s</span></summary>
      {renderRows(rest)}
    </details>}
  </div>
}
