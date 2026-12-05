'use client'

import Link, { type LinkProps } from 'next/link'
import { useRouter } from 'next/navigation'
import { createContext, useContext, type ReactNode } from 'react'
import styles from './DashboardNavigation.module.css'
import { isPlaybookPage } from './PlaybookNavigation'

export const primaryPages = [
  ['/dashboard', 'Command center'],
  ['/dashboard/feedback', 'Feedback inbox'],
  ['/dashboard/themes', 'Recurring issues'],
  ['/dashboard/playbooks', 'Playbooks'],
  ['/dashboard/devices', 'Live devices'],
  ['/dashboard/team', 'Team'],
  ['/dashboard/assistant', 'Ask Replova'],
  ['/dashboard/corrective-actions', 'Corrective actions'],
] as const

export function usesWorkspaceShell(pathname: string) {
  return isPlaybookPage(pathname) || pathname === '/dashboard/workflows' || pathname === '/dashboard/knowledge' || pathname.startsWith('/dashboard/knowledge/') || pathname === '/dashboard/agents' || pathname.startsWith('/dashboard/agents/') || primaryPages.some(([path]) => pathname === path) || pathname === '/dashboard/billing' || pathname.startsWith('/dashboard/settings')
}

export const WorkspaceNavigation = createContext<{
  active: string
  scope: string
  filterPending: boolean
  sectionLabel?: string
  loadingCard?: string
  preview?: boolean
  overviewOnly?: boolean
  navigate: (url: string) => void
  filter: (url: string, card?: string) => void
}>({ active: '', scope: '', filterPending: false, navigate: () => {}, filter: () => {} })

function previewHref(path: string) {
  const segment = path.split('?')[0].split('/')[2]
  return '#demo-' + (segment || 'overview')
}

export function DashboardPanelLink({ href, ...props }: Omit<FilterLinkProps, 'card'>) {
  const { preview, overviewOnly, navigate } = useContext(WorkspaceNavigation)
  if (overviewOnly) return <a {...props} href="#overview" aria-disabled="true" onClick={event=>event.preventDefault()} />
  return <Link {...props} href={preview ? previewHref(href) : href} onNavigate={event => {
    if (preview) { event.preventDefault(); navigate(href) }
  }} />
}

export function dashboardPageLabel(pathname: string) {
  const primary = primaryPages.find(([path]) => pathname === path)
  if (primary) return primary[1]
  const segment = pathname.split('/')[2]
  return ({
    knowledge: 'Business knowledge', workflows: 'Workflows', agents: 'Operational agents', applicants: 'Applicants', billing: 'Billing', competitors: 'Competitors', dot: 'Dot',
    'feedback-demo': 'Feedback Demo', playbook: 'Playbook', playbooks: 'Playbooks',
    'review-requests': 'Review Requests', reviews: 'Reviews', settings: 'Settings',
    tap: 'Tap', youtube: 'YouTube Studio',
  } as Record<string, string>)[segment] ?? 'Overview'
}

type FilterLinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & Pick<LinkProps, 'prefetch'> & { href: string; card?: string }

export function DashboardFilterLink({ href, card, ...props }: FilterLinkProps) {
  const { filter } = useContext(WorkspaceNavigation)
  return <Link {...props} href={href} onNavigate={event => { event.preventDefault(); filter(href,card) }} />
}

const icons = [
  'M3 4v16h18M8 16v-4m5 4V8m5 8v-6',
  'M5 4.5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-4 3v-3a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM7 9h10M7 13h7',
  'M12 3 3 8l9 5 9-5-9-5ZM3 12l9 5 9-5M3 16l9 5 9-5',
  'M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M8 3h8v4H8zM8 14l2.5 2.5L16 11',
  'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6Zm3 13v2m10-2v2M9 9a4 4 0 0 1 0 5m3-7a7 7 0 0 1 0 9',
  'M15 20v-2a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v2m18 0v-2a3 3 0 0 0-3-3M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm3-3.5a3.5 3.5 0 0 1 0 7',
  'M4 5h16v12H9l-5 4V5zM8 10h8M8 13h5',
  'M4 5h9v14H4zM7 9h3m-3 4h3m4 1 2 2 5-6',
]

const sideGroups = [
  { label:'Workspace', paths:['/dashboard','/dashboard/assistant','/dashboard/knowledge','/dashboard/team'] },
  { label:'Customer experience', paths:['/dashboard/devices','/dashboard/feedback','/dashboard/themes'] },
  { label:'Operations', paths:['/dashboard/agents','/dashboard/playbooks','/dashboard/corrective-actions','/dashboard/workflows'] },
] as const

const sidePages = [
  ['/dashboard/agents', 'Operational agents', 'M5 7h14v12H5zM12 4v3M9 11h.1m5.9 0h.1M8 15h8'],
  [primaryPages[0][0], primaryPages[0][1], icons[0]],
  ['/dashboard/knowledge', 'Business knowledge', 'M4 6h6l2 2h8v11H4zM8 12h8m-8 3h6'],
  ...[4, 1, 2, 3, 7, 5, 6].map(index => [...primaryPages[index], icons[index]] as const),
  ['/dashboard/workflows', 'Workflows', 'M4 5h6v5H4zM14 14h6v5h-6zM7 10v6h7'],
] as const

export function DashboardNavigation({ variant }: { variant: 'side' | 'top' }) {
  const router = useRouter()
  const { active, scope, navigate, preview, overviewOnly } = useContext(WorkspaceNavigation)
  const activePage = isPlaybookPage(active) ? '/dashboard/playbooks' : active
  const base = variant === 'side' && !preview && !overviewOnly
    ? sidePages
    : primaryPages.map(([path, label], i) => [path, label, icons[i]] as const)
  const pages = base.filter(([path]) => !(preview || overviewOnly) || path !== '/dashboard/corrective-actions')
  const current = activePage
  const index = overviewOnly ? 0 : pages.findIndex(([path]) =>
    path === current || path !== '/dashboard' && current.startsWith(path + '/'))

  const style = { '--item': Math.max(index, 0) } as React.CSSProperties
  const links = pages.map(([path, label, icon], i) => overviewOnly && i !== index ? <span key={path} className={styles.sampleItem} aria-disabled="true">
      {variant === 'side' && <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>}{label}
    </span> : <Link key={path} href={overviewOnly ? '#overview' : preview ? previewHref(path) : path + scope}
      aria-label={label} title={label} aria-current={i === index ? 'page' : undefined}
      onMouseEnter={() => { if (!preview && !overviewOnly && i !== index) router.prefetch(path + scope) }}
      onFocus={() => { if (!preview && !overviewOnly && i !== index) router.prefetch(path + scope) }}
      onNavigate={event => { event.preventDefault(); navigate(path + scope) }}>
      {variant === 'side' && <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>}
      <span>{label}</span>
    </Link>)
  return <nav className={variant === 'side' ? styles.side : styles.top} aria-label={variant === 'side' ? 'Workspace navigation' : 'Dashboard tabs'} style={style}>
    {base === sidePages
      ? sideGroups.map(group => <div className={styles.group} key={group.label} role="group" aria-label={group.label}>
        <span className={styles.groupLabel} aria-hidden="true">{group.label}</span>
        {group.paths.map(path => links[pages.findIndex(page => page[0] === path)])}
      </div>)
      : <><span aria-hidden="true" className={styles.indicator} data-active={index >= 0} />{links}</>}
  </nav>
}

export function PanelTransition({ children, pathname }: { children: ReactNode; pathname: string }) {
  return <div key={pathname} data-dashboard-panel className={styles.panel}>{children}</div>
}
