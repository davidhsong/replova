import Link from 'next/link'
import { primaryPages, WorkspaceNavigation } from './DashboardNavigation'
import { useContext, type RefObject } from 'react'
import { useHydrated } from '../useHydrated'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import type { Plan } from '@/lib/planLimits'
import styles from './DashboardShell.module.css'

type Props = {
  workspaceName: string
  plan?: Plan
  pathname?: string
  primary?: boolean
  product: string
  trigger: RefObject<HTMLButtonElement | null>
  navTrigger: RefObject<HTMLButtonElement | null>
  navigationOpen: boolean
  navigationCollapsed: boolean
  assistantOpen: boolean
  sideOnly?: boolean
  onNavigationToggle: () => void
  onNavigationCollapseToggle: () => void
  onAssistantToggle: () => void
}

const PLAN_LABELS: Record<Plan, string> = {
  starter: 'Starter',
  growth: 'Growth',
  agency: 'Agency',
}

function pageTrail(pathname: string) {
  if (pathname === '/dashboard/workflows') return ['Workflows']
  if (pathname === '/dashboard/corrective-actions') return ['Corrective actions']
  if (pathname.startsWith('/dashboard/knowledge')) return ['Business knowledge']
  if (pathname.startsWith('/dashboard/agents')) return ['Operational agents']
  if (pathname.startsWith('/dashboard/playbooks')) return ['Playbooks']
  if (pathname === '/dashboard/dot') return ['Replova Dot', 'Placements']
  if (pathname === '/dashboard/tap') return ['Tap']
  if (pathname === '/dashboard/feedback') return ['Feedback']
  if (pathname === '/dashboard') return ['Overview']
  if (pathname.startsWith('/dashboard/playbook/demo')) return ['Playbook', 'Synthetic demo']
  if (pathname.startsWith('/dashboard/playbook')) return ['Playbook']
  if (pathname.startsWith('/dashboard/feedback-demo')) return ['Feedback demo']
  if (pathname.startsWith('/dashboard/competitors')) return ['Competitors']
  if (pathname.startsWith('/dashboard/review-requests')) return ['Review requests']
  if (pathname.startsWith('/dashboard/applicants')) return ['Applicants']
  if (pathname.startsWith('/dashboard/billing')) return ['Billing']
  if (pathname.startsWith('/dashboard/settings')) return ['Settings']
  if (pathname.startsWith('/dashboard/youtube/videos/')) return ['YouTube Studio', 'Video comments']
  if (pathname.startsWith('/dashboard/youtube/videos')) return ['YouTube Studio', 'Videos']
  if (pathname.startsWith('/dashboard/youtube/playlists/')) return ['YouTube Studio', 'Playlist']
  if (pathname.startsWith('/dashboard/youtube/playlists')) return ['YouTube Studio', 'Playlists']
  if (pathname.startsWith('/dashboard/youtube/replies')) return ['YouTube Studio', 'Reply queue']
  if (pathname.startsWith('/dashboard/youtube')) return ['YouTube Studio']
  return ['Review center']
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  )
}

function NavigationRailIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3.5" y="4" width="17" height="16" rx="2" />
      <path d="M9 4v16" />
      <path d={collapsed ? 'm13 9 3 3-3 3' : 'm16 9-3 3 3 3'} />
    </svg>
  )
}

export default function DashboardHeader({
  workspaceName,
  plan,
  pathname, primary, product, trigger, navTrigger,
  navigationOpen,
  navigationCollapsed,
  assistantOpen,
  sideOnly,
  onNavigationToggle,
  onNavigationCollapseToggle,
  onAssistantToggle,
}: Props) {
  const hydrated = useHydrated()
  const trail = pathname ? pageTrail(pathname) : ['Replova ' + product]
  const { workflowHistory, scope } = useContext(WorkspaceNavigation)
  const approvalQueue = new URLSearchParams(scope)
  approvalQueue.set('stage', 'Awaiting approval')
  const currentPage = workflowHistory ? 'Workflow history' : primaryPages.find(([path]) => path === pathname)?.[1] ?? trail[0]

  return (
    <header className={styles.header} data-side-only={sideOnly}>
      <div className={styles.headerContext}>
        <button
          type="button"
          ref={navTrigger} className={styles.menuButton} disabled={!hydrated}
          aria-label={navigationOpen ? 'Close navigation' : 'Open navigation'}
          aria-controls="dashboard-navigation"
          aria-expanded={navigationOpen}
          onClick={onNavigationToggle}
        >
          <MenuIcon />
        </button>
        {!primary && <button
          type="button"
          className={styles.collapseButton} disabled={!hydrated}
          aria-label={navigationCollapsed ? 'Expand navigation' : 'Collapse navigation'}
          aria-controls="dashboard-navigation"
          aria-pressed={navigationCollapsed}
          onClick={onNavigationCollapseToggle}
        >
          <NavigationRailIcon collapsed={navigationCollapsed} />
        </button>}
        {primary && <button type="button" className={styles.crumbToggle} disabled={!hydrated}
          aria-label={navigationCollapsed ? 'Expand navigation' : 'Collapse navigation'}
          aria-controls="dashboard-navigation" aria-expanded={!navigationCollapsed}
          onClick={onNavigationCollapseToggle}>
          <NavigationRailIcon collapsed={navigationCollapsed} />
        </button>}
        <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
          <span className={styles.workspaceName}>{primary ? currentPage : workspaceName}</span>
          {(primary ? [workspaceName] : trail).map(item => (
            <span key={item} className={styles.breadcrumbItem}>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>
              <span>{item}</span>
            </span>
          ))}
        </nav>
      </div>

      <div className={styles.headerActions}>
        {plan && <Link className={styles.attentionLink} href={'/dashboard/corrective-actions?' + approvalQueue}
          aria-label="Actions awaiting approval" title="Actions awaiting approval">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 16h5m-2.5-13a4.5 4.5 0 0 0-4.5 4.5v2.6L4 12v1h12v-1l-1.5-1.9V7.5A4.5 4.5 0 0 0 10 3Z" /></svg>
        </Link>}

        {plan && !primary && <span className={styles.planLabel}>{PLAN_LABELS[plan]}</span>}
        <button
          type="button"
          hidden={pathname === '/dashboard/assistant'} ref={trigger} className={styles.assistantToggle} disabled={!hydrated}
          aria-label={assistantOpen ? 'Close ask Replova AI' : 'Open ask Replova AI'}
          aria-controls="ask-replova-panel"
          aria-expanded={assistantOpen}
          onClick={onAssistantToggle}
        >
          <span className={styles.assistantIcon}><ReplovaLogo variant="icon" surface="dark" height={12} decorative /></span>
          <span>Ask Replova</span>
          {pathname && <svg className={styles.assistantChevron} viewBox="0 0 16 16" aria-hidden="true"><path d="m6 4 4 4-4 4" /></svg>}
        </button>
      </div>
    </header>
  )
}
