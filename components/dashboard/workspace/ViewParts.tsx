import { DashboardPanelLink } from '@/components/dashboard/shell/DashboardNavigation'
import type { ReactNode } from 'react'
import type { Query } from '@/lib/pilot/feedback'
import { dashboardUrl, dateLabel, shiftDay, type WorkspaceScope } from '@/lib/workspaceFeedback'
import { DashboardFilters } from './DashboardFilters'
import { DateRangeMenu, FilterSelect } from './FilterMenus'
import { CardLoading } from './CardLoading'
import styles from './WorkspaceViews.module.css'

export { styles }
export function Card({ title, description, controls, children, loading }: {
  title: string; description?: string; controls?: ReactNode; children: ReactNode; loading?: string;
}) {
  return <section className={styles.card}>
    <header className={styles.cardHeader}><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{controls}</header>
    {children}
    {loading && <CardLoading id={loading} label={title} />}
  </section>
}
export function Select({ name, label, value, options }: {
  name: string; label: string; value?: string; options: [string, string][];
}) {
  return <FilterSelect name={name} label={label} value={value} options={options} />
}
function ScopeIcon({ type }: { type: 'pin' | 'calendar' | 'filter' }) {
  return <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.2">
    <path d={type === 'pin' ? 'M8 14s4-4 4-7a4 4 0 1 0-8 0c0 3 4 7 4 7zM8 8a1 1 0 1 0 0-2 1 1 0 0 0 0 2z'
      : type === 'calendar' ? 'M3 4h10v10H3zM3 7h10M5 2v4m6-4v4' : 'M2 3h12L9 8v5l-2-1V8z'} />
  </svg>
}
export function ScopeBar({ scope, children, comparison, extra, action, readOnly, allowAllDates = true }: {
  scope: Pick<WorkspaceScope,'location'|'locations'|'q'|'start'|'end'|'days'>; children?: ReactNode; comparison?: string; extra?: ReactNode; action?: ReactNode; readOnly?: boolean; allowAllDates?: boolean;
}) {
  const { location, locations, q, start, end, days } = scope
  return <div className={styles.toolbar}>
    {readOnly ? <><span className={styles.scopeControl}><ScopeIcon type="pin" /> <span className={styles.sampleScope}>All locations</span></span>
      <span className={styles.scopeControl}><ScopeIcon type="calendar" /> <span className={styles.sampleScope}>Last 7 days</span></span></> : <>
    <DateRangeMenu start={q.start} end={q.end} icon={<ScopeIcon type="filter" />} />
    <span className={styles.scopeControl} data-scope-control="location"><ScopeIcon type="pin" /><Select name="location" label="Location" value={location?.id ?? 'all'} options={[
      ['all', 'All locations'], ...locations.map(l => [l.id, l.name] as [string, string]),
    ]} /></span>
    <span className={styles.scopeControl} data-scope-control="range"><ScopeIcon type="calendar" /><Select name="range" label="Date range" value={q.range ?? (q.start && q.end ? 'custom' : '7')} options={[
      ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['custom','Custom dates'],
      ...(allowAllDates ? [['all', 'All time'] as [string,string]] : []),
    ]} /></span>
    {children}</>}
    {comparison && (comparison !== 'prior' || q.range !== 'all') && <small className={styles.comparison}>{comparison === 'prior'
      ? `Compared with ${dateLabel(shiftDay(start, -days))}–${dateLabel(shiftDay(start, -1))}` : comparison}</small>}
    {extra}
    {q.range!=='all' && <small className={styles.dateRange}>{dateLabel(start)} – {dateLabel(end)}, {end.slice(0, 4)}</small>}
    {action}
  </div>
}
export function ViewFilters({ path, scope, children, card }: { path: string; scope: Pick<WorkspaceScope,'q'>; children: ReactNode; card?: string }) {
  return <DashboardFilters key={JSON.stringify(scope.q)} path={path} card={card}>
    {scope.q.product && <input type="hidden" name="product" value={scope.q.product} />}
    {children}
  </DashboardFilters>
}
export function EvidenceLink({ scope, query, children }: { scope: Pick<WorkspaceScope,'query'|'start'|'end'>; query: Query; children: ReactNode }) {
  return <DashboardPanelLink className={styles.textLink} href={dashboardUrl('/dashboard/feedback', scope.query, {
    start: scope.start, end: scope.end, ...query,
  })}>{children} <span aria-hidden="true">→</span></DashboardPanelLink>
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className={styles.empty}>{children}</p>
}
