import { DashboardFilterLink } from '@/components/dashboard/shell/DashboardNavigation'
import type { Day } from '@/lib/workspaceFeedback'
import { DeviceChartPoints } from './DeviceChartPoints'
import styles from './WorkspaceViews.module.css'

const ratingColors = ['var(--chart-primary)','var(--chart-secondary)','var(--chart-light)']
const lineColors = ['#344258','#71839a','#525e65','#84857d','#6a6779']
export type Column = { label: string; values: number[]; day?: string; through?: string }
export type Series = { id: string; name: string; values: number[]; color?: string }
const pointDate = new Intl.DateTimeFormat('en-US',{ month:'short', day:'numeric', year:'numeric', timeZone:'UTC' })

export function curvedPath(values: number[], x: (index: number) => number, y: (value: number) => number) {
  return values.map((value, index) => {
    if (index === 0) return `M ${x(index)} ${y(value)}`
    const middle = (x(index - 1) + x(index)) / 2
    return `C ${middle} ${y(values[index - 1])} ${middle} ${y(value)} ${x(index)} ${y(value)}`
  }).join(' ')
}

export function Chart({ columns, series, mode = 'ratings', label, large = false, destinations, selected, caption = 'Daily responses', seriesMax }: {
  columns: Column[]; series?: Series[]; mode?: 'ratings' | 'themes' | 'devices'; label: string; large?: boolean; destinations?: string[]; selected?: number; caption?: string;
  seriesMax?: number
}) {
  const w = 368, h = large ? 196 : 135, bottom = h - (mode === 'themes' ? 34 : 20), top = 15, left = 24, right = w - 10
  const palette = mode === 'themes' ? ['#344258','#a9b3c0'] : ratingColors
  const totals = columns.map(column => column.values.reduce((a, b) => a + b, 0))
  const max = Math.max(1, seriesMax ?? Math.max(...totals))
  const step = series ? Math.ceil(max / 4) : max <= 4 ? 1 : Math.ceil(max / 4 / 5) * 5
  const peak = step * 4
  const y = (n: number) => bottom - n / peak * (bottom - top)
  const slot = (right - left) / Math.max(columns.length, 1)
  const x = (i: number) => left + slot * (i + .5)
  const barWidth = Math.min(mode === 'themes' ? 32 : 23, slot * .62)
  const pointColor = (s: Series, i: number) => s.color ?? lineColors[i % lineColors.length]
  return <figure className={styles.chart} aria-label={label}>
    {mode === 'ratings' && <figcaption>{caption}</figcaption>}
    {mode === 'themes' && <Legend mode="themes" labels={['Praise','Concerns']} />}
    <div className={styles.chartPlot}>
    <svg viewBox={`0 0 ${w} ${h}`} role={destinations ? 'group' : 'img'} aria-label={label}>
      {Array.from({ length: 5 }, (_, i) => <g key={i}>
        <line x1={left} x2={right} y1={y(i * step)} y2={y(i * step)} stroke="var(--workspace-rule)" />
        <text x={left - 5} y={y(i * step) + 3} textAnchor="end">{i * step}</text>
      </g>)}
      {columns.map(({ label, values }, i) => {
        let stack = 0
        const words = label.split(' ')
        const wrapped = mode === 'themes' && label.length > 11 && words.length > 1
        const labelY = mode === 'themes' ? h - 20 : h - 5
        const shape = <g key={i}>
          {!series && <title>{label + ': ' + totals[i]}</title>}
          {!series && values.map((value, j) => {
            stack += value
            return <rect key={j} x={x(i) - barWidth / 2} y={y(stack)} width={barWidth} height={y(0) - y(value)} fill={palette[j]} />
          })}
          {!series && totals[i] > 0 && columns.length < 15 && <text x={x(i)} y={y(totals[i]) - 4} textAnchor="middle">{totals[i]}</text>}
          {(series ? i % Math.ceil(columns.length / 8) === 0 : columns.length < 17 || i % Math.ceil(columns.length / 10) === 0) &&
            <text x={x(i)} y={labelY} textAnchor="middle" fontWeight={i === selected ? 700 : undefined}>
              {wrapped ? <><tspan x={x(i)}>{words[0]}</tspan><tspan x={x(i)} dy="11">{words.slice(1).join(' ')}</tspan></> : label}
            </text>}
          {i === selected && <line x1={x(i)-14} x2={x(i)+14} y1={h-4} y2={h-4} stroke="#244762" />}
          {destinations?.[i] && <rect x={x(i)-slot/2} width={slot} y="0" height={h} fill="transparent" />}
        </g>
        return destinations?.[i] ? <DashboardFilterLink key={i} href={destinations[i]} aria-label={'Show ' + label}>{shape}</DashboardFilterLink> : shape
      })}
      {series?.map((s, i) => <g key={s.id}>
        <path d={curvedPath(s.values, x, y)} fill="none" stroke={pointColor(s, i)} strokeWidth="1" />
        {s.values.map((n, j) => (n > 0 || series.length === 1) &&
          <circle key={j} cx={x(j)} cy={y(n)} r="1.25" fill={pointColor(s, i)} />)}
      </g>)}
    </svg>
    {mode === 'devices' && series && series.length > 0 && <DeviceChartPoints width={w} height={h}
      key={JSON.stringify(series) + columns[0]?.day}
      rows={series.map((s,i) => s.values.map((count,j) => ({
        name:s.name, x:x(j), y:y(count), count, color:pointColor(s, i),
        date:columns[j].day ? pointDate.format(new Date(columns[j].day + 'T00:00:00Z')) +
          (columns[j].through ? ' to ' + pointDate.format(new Date(columns[j].through + 'T00:00:00Z')) : '') : columns[j].label,
      })))} />}
    </div>
  </figure>
}

export function Legend({ labels, mode }: { labels: string[]; mode?: 'themes' | 'devices' }) {
  return <div className={styles.legend + (mode === 'devices' ? ' ' + styles.deviceLegend : mode === 'themes' ? ' ' + styles.themeLegend : '')}>{labels.map((label, i) => <span key={label}>
    <i style={{ background: (mode === 'devices' ? lineColors : mode === 'themes' ? ['#344258','#a9b3c0'] : ratingColors)[i] }} />{label}
  </span>)}</div>
}

export function dayColumns(start: string, days: number, rows: Day[]) {
  const map = new Map(rows.map(row => [row.day, row]))
  const format = new Intl.DateTimeFormat('en-US', days <= 7
    ? { weekday: 'short', timeZone: 'UTC' } : { month: 'numeric', day: 'numeric', timeZone: 'UTC' })
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(Date.parse(start) + i * 86400000)
    const day = date.toISOString().slice(0, 10)
    const row = map.get(day)
    return { day, label: format.format(date), values: [row?.high ?? 0, row?.mid ?? 0, row?.low ?? 0] }
  })
}

export function chartPeriods(start: string, days: number) {
  const interval = days <= 31 ? 1 : 7 * Math.ceil(days / (24 * 7))
  const label = new Intl.DateTimeFormat('en-US', { month: 'numeric', day: 'numeric', timeZone: 'UTC' })
  const intervals = Array.from({ length: Math.ceil(days / interval) }, (_, i) => {
    const date = new Date(Date.parse(start) + i * interval * 86400000)
    const through = new Date(Date.parse(start) + Math.min(days - 1, (i + 1) * interval - 1) * 86400000)
    return { day: date.toISOString().slice(0, 10), through: interval === 1 ? undefined : through.toISOString().slice(0, 10), label: label.format(date), values: [0, 0, 0] }
  })
  const index = (date: string) => Math.floor((Date.parse(date) - Date.parse(start)) / (interval * 86400000))
  return { columns: intervals, index, interval }
}
