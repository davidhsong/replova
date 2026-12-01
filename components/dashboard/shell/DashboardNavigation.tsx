'use client'

import Link, { type LinkProps } from 'next/link'
import { useRouter } from 'next/navigation'
import { createContext, useContext, type ReactNode } from 'react'
import styles from './DashboardNavigation.module.css'

export const primaryPages = [
  ['/dashboard', 'Overview'],
  ['/dashboard/feedback', 'All Feedback'],
  ['/dashboard/themes', 'Themes'],
  ['/dashboard/playbooks', 'Playbooks'],
  ['/dashboard/devices', 'Live Devices'],
  ['/dashboard/team', 'Team'],
] as const

export function usesWorkspaceShell(pathname: string) {
  return primaryPages.some(([path]) => pathname === path) || pathname === '/dashboard/billing' || pathname.startsWith('/dashboard/settings')
}

export const WorkspaceNavigation = createContext<{
  active: string
  scope: string
  filterPending: boolean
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
    applicants: 'Applicants', billing: 'Billing', competitors: 'Competitors', dot: 'Dot',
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
]

export function DashboardNavigation({ variant }: { variant: 'side' | 'top' }) {
  const router = useRouter()
  const { active, scope, navigate, preview, overviewOnly } = useContext(WorkspaceNavigation)
  const index = overviewOnly ? 0 : primaryPages.findIndex(([path]) => path === active || path !== '/dashboard' && active.startsWith(path + '/'))
  const offsets = [0, 82.53, 176.68, 248.78, 333.4, 410.2]
  const sizes = [61.7, 79.7, 57.1, 68.5, 76.8, 53]
  const style = {
    '--item': Math.max(index, 0),
    '--mobile-x': [0, 66, 155, 213, 288, 379][index] / 4.32 || 0,
    '--mobile-w': [66, 89, 58, 75, 91, 53][index] / 432 || 0,
    '--x': (offsets[index] ?? 0) + 'px',
    '--w': sizes[index] ?? sizes[0],
  } as React.CSSProperties
  return <nav className={variant === 'side' ? styles.side : styles.top} aria-label={variant === 'side' ? 'Workspace navigation' : 'Dashboard tabs'} style={style}>
    <span aria-hidden="true" className={styles.indicator} data-active={index >= 0} />
    {primaryPages.map(([path, label], i) => overviewOnly && i !== index ? <span key={path} className={styles.sampleItem} aria-disabled="true">
      {variant === 'side' && <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icons[i]} /></svg>}{label}
    </span> : <Link key={path} href={overviewOnly ? '#overview' : preview ? previewHref(path) : path + scope}
      aria-current={i === index ? 'page' : undefined}
      onMouseEnter={() => { if (!preview && !overviewOnly && i !== index) router.prefetch(path + scope) }}
      onFocus={() => { if (!preview && !overviewOnly && i !== index) router.prefetch(path + scope) }}
      onNavigate={event => { event.preventDefault(); navigate(path + scope) }}>
      {variant === 'side' && <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icons[i]} /></svg>}
      <span>{label}</span>
    </Link>)}
  </nav>
}

export function PanelTransition({ children, pathname }: { children: ReactNode; pathname: string }) {
  return <div key={pathname} data-dashboard-panel className={styles.panel}>{children}</div>
}
