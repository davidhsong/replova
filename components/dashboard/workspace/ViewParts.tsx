import Link from 'next/link'
import type { ReactNode } from 'react'
import type { Query } from '@/lib/pilot/feedback'
import { dashboardUrl, dateLabel, shiftDay, type WorkspaceScope } from '@/lib/workspaceFeedback'
import { DashboardFilters } from './DashboardFilters'
import styles from './WorkspaceViews.module.css'

export { styles }
export function Card({ title, description, controls, children }: {
  title: string; description?: string; controls?: ReactNode; children: ReactNode;
}) {
  return <section className={styles.card}>
    <header className={styles.cardHeader}><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{controls}</header>
    {children}
  </section>
}
export function Select({ name, label, value, options }: {
  name: string; label: string; value?: string; options: [string, string][];
}) {
  return <select aria-label={label} name={name} defaultValue={value ?? ''}>
    {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
  </select>
}
function ScopeIcon({ type }: { type: 'pin' | 'calendar' | 'filter' }) {
  return <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.2">
    <path d={type === 'pin' ? 'M8 14s4-4 4-7a4 4 0 1 0-8 0c0 3 4 7 4 7zM8 8a1 1 0 1 0 0-2 1 1 0 0 0 0 2z'
      : type === 'calendar' ? 'M3 4h10v10H3zM3 7h10M5 2v4m6-4v4' : 'M2 3h12L9 8v5l-2-1V8z'} />
  </svg>
}
export function ScopeBar({ scope, children, comparison, extra, action }: {
  scope: WorkspaceScope; children?: ReactNode; comparison?: string; extra?: ReactNode; action?: ReactNode;
}) {
  const { location, locations, q, start, end, days } = scope
  return <div className={styles.toolbar}>
    <details className={styles.dates} data-date-range><summary aria-label="Custom dates"><ScopeIcon type="filter" /></summary>
      <div><label>Start <input type="date" name="start" defaultValue={q.start} /></label>
      <label>End <input type="date" name="end" defaultValue={q.end} /></label>
      <button type="submit">Apply dates</button></div>
    </details>
    <span className={styles.scopeControl} data-scope-control="location"><ScopeIcon type="pin" /><Select name="location" label="Location" value={location?.id ?? 'all'} options={[
      ['all', 'All locations'], ...locations.map(l => [l.id, l.name] as [string, string]),
    ]} /></span>
    <span className={styles.scopeControl} data-scope-control="range"><ScopeIcon type="calendar" /><Select name="range" label="Date range" value={q.range ?? (q.start && q.end ? 'custom' : '7')} options={[
      ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['custom','Custom dates'],
      ...(q.range === 'all' ? [['all', 'All dates'] as [string, string]] : []),
    ]} /></span>
    {children}
    {comparison && <small className={styles.comparison}>{comparison === 'prior'
      ? `Compared with ${dateLabel(shiftDay(start, -days))}–${dateLabel(shiftDay(start, -1))}` : comparison}</small>}
    {extra}
    <small className={styles.dateRange}>{dateLabel(start)} – {dateLabel(end)}, {end.slice(0, 4)}</small>
    {action}
  </div>
}
export function ViewFilters({ path, scope, children }: { path: string; scope: WorkspaceScope; children: ReactNode }) {
  return <DashboardFilters key={JSON.stringify(scope.q)} path={path}>
    {scope.q.product && <input type="hidden" name="product" value={scope.q.product} />}
    {children}
  </DashboardFilters>
}
export function EvidenceLink({ scope, query, children }: { scope: WorkspaceScope; query: Query; children: ReactNode }) {
  return <Link className={styles.textLink} href={dashboardUrl('/dashboard/feedback', scope.query, {
    start: scope.start, end: scope.end, ...query,
  })}>{children} <span aria-hidden="true">→</span></Link>
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className={styles.empty}>{children}</p>
}
