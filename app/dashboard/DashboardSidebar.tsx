'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useContext, useEffect, useRef, useState } from 'react'
import {
  IconCard,
  IconCog,
  IconSignOut,
} from '@/components/icons'
import LocationSwitcherClient from '@/components/dashboard/LocationSwitcherClient'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import { getSupabaseBrowser } from '@/utils/supabase/client'
import type { Plan } from '@/lib/planLimits'
import { dashboardProducts, productRoutes, selectedProduct, type DashboardProduct } from '@/lib/dashboardProduct'
import styles from './DashboardSidebar.module.css'
import { WorkspaceSearch } from '@/components/dashboard/shell/WorkspaceSearch'
import { SidebarConversations } from './assistant/SidebarConversations'
import { NavItemIcon } from '@/components/marketing/NavItemIcon'
import { DashboardNavigation, WorkspaceNavigation } from '@/components/dashboard/shell/DashboardNavigation'

type Location = { id: string; name: string; active: boolean }

interface Props {
  restaurantName: string
  plan: Plan
  displayName: string
  initials: string
  avatarUrl?: string
  userEmail: string
  locations: Location[]
  activeLocationId: string | null
  locationLimit: number
  recruiting?: boolean
  overviewOnly?: boolean
}

const PLAN_LABELS: Record<Plan, string> = {
  starter: 'Starter',
  growth: 'Growth',
  agency: 'Agency',
}

function Chevron({ down = false }: { down?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={down ? styles.chevronDown : undefined}>
      <path d="m5.5 3.5 4.5 4.5-4.5 4.5" />
    </svg>
  )
}

export default function DashboardSidebar(props: Props) {
  const pathname = usePathname()
  const product = selectedProduct(pathname, useSearchParams().get('product'))
  return <DashboardSidebarContent {...props} pathname={pathname} product={product} />
}

export function DashboardSidebarContent({
  restaurantName,
  plan,
  displayName,
  initials,
  avatarUrl,
  userEmail,
  locations,
  activeLocationId,
  locationLimit,
  overviewOnly,
  recruiting,
  pathname,
  product,
}: Props & { pathname:string; product:DashboardProduct }) {
  const router = useRouter()
  const { navigate, workflowHistory, scope } = useContext(WorkspaceNavigation)
  const shared = (path: string) => product === 'Dot' ? path : path + '?product=' + product
  const [pendingReviewCount, setPendingReviewCount] = useState(0)
  useEffect(() => {
    const update = (event: Event) =>
      setPendingReviewCount(Number((event as CustomEvent).detail?.count) || 0)
    window.addEventListener('replova:playbook-review-count', update)
    return () => window.removeEventListener('replova:playbook-review-count', update)
  }, [])
  const accountTrigger = useRef<HTMLButtonElement>(null)
  const accountMenuRef = useRef<HTMLDivElement>(null)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  useEffect(() => {
    function closeMenus(event: PointerEvent) {
      if (!(event.target instanceof Node)) return
      if (!accountMenuRef.current?.contains(event.target)) setAccountMenuOpen(false)
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape' && accountMenuOpen) {
        setAccountMenuOpen(false)
        accountTrigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', closeMenus)
    document.addEventListener('keydown', closeOnEscape, true)
    return () => {
      document.removeEventListener('pointerdown', closeMenus)
      document.removeEventListener('keydown', closeOnEscape, true)
    }
  }, [accountMenuOpen])

  useEffect(() => {
    if (!accountMenuOpen) return
    accountMenuRef.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus({ preventScroll:true })
  }, [accountMenuOpen])

  async function handleSignOut() {
    await getSupabaseBrowser().auth.signOut()
    window.location.replace('/signin')
  }

  return (
    <aside className={styles.sidebar}>
      <Link href={overviewOnly ? '#overview' : '/dashboard'} className={styles.brand} aria-label="Replova dashboard">
        <ReplovaLogo
          className={styles.brandFull}
          variant="primary"
          surface="dark"
          height={32}
          decorative
          eager
        />
        <ReplovaLogo
          className={styles.brandIcon}
          variant="icon"
          surface="dark"
          height={22}
          decorative
          eager
        />
      </Link>

      {!overviewOnly && <div className={styles.quickActions}>
        <Link href={'/dashboard/assistant' + scope} className={styles.newConversation} aria-label="New conversation" title="New conversation"
          onNavigate={event => {
            if (pathname !== '/dashboard/assistant' || plan === 'starter') return
            event.preventDefault()
            window.dispatchEvent(new Event('replova:new-conversation'))
          }}>
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg><span>New conversation</span>
        </Link>
        <WorkspaceSearch locations={locations} />
      </div>}
      {!overviewOnly && <details className={styles.contextPicker}><summary>{restaurantName}</summary>
      <label className={styles.productPicker}><span>Product</span><b className={styles.compactProduct} aria-hidden="true">{product}</b>
        <select aria-label="Switch product" value={product} onChange={e=>router.push(productRoutes[e.target.value as DashboardProduct])}>
          {dashboardProducts.map(p=><option key={p} value={p}>Replova {p}</option>)}
        </select>
      </label>
      <div className={styles.workspaceCard}>
        <div className={styles.workspaceRow}>
          <div className={styles.workspaceSymbol} aria-hidden="true">
            {restaurantName.slice(0, 1).toUpperCase()}
          </div>
          <div className={styles.workspaceCopy}>
            <strong>{restaurantName}</strong>
            <span>
              {locations.length} location{locations.length !== 1 ? 's' : ''}
              <i aria-hidden="true" />
              {PLAN_LABELS[plan]}
            </span>
          </div>
        </div>
        {locations.length > 1 || (locations.length === 1 && locationLimit > 1) ? (
          <div className={styles.locationSwitcher}>
            <LocationSwitcherClient
              locations={locations}
              activeLocationId={activeLocationId ?? locations[0].id}
              locationLimit={locationLimit}
              currentCount={locations.length}
            />
          </div>
        ) : null}
      </div>


      </details>}
      <div className={styles.railScroll}><span className={styles.groupTitle}>Operations</span>
      <DashboardNavigation variant="side" />
      {!overviewOnly && <nav className={styles.knowledgeNav} aria-label="Tools and resources">
        <span className={styles.groupTitle}>Tools and resources</span>
        <Link href="/dashboard/knowledge" aria-label="Business knowledge" title="Business knowledge" aria-current={pathname.startsWith('/dashboard/knowledge') ? 'page' : undefined}><NavItemIcon name="document" className={styles.railIcon} /><span>Business knowledge</span></Link>
        <Link href="/dashboard/agents" aria-label="Operational agents" title="Operational agents" aria-current={pathname.startsWith('/dashboard/agents') ? 'page' : undefined}><NavItemIcon name="core" className={styles.railIcon} /><span>Operational agents</span></Link>
        <Link href={'/dashboard/workflows' + scope} aria-label="Workflows" title="Workflows" aria-current={workflowHistory || pathname === '/dashboard/workflows' ? 'page' : undefined}><NavItemIcon name="tasks" className={styles.railIcon} /><span>Workflows</span></Link>
      </nav>}
      {!overviewOnly && plan !== 'starter' && <SidebarConversations pathname={pathname} />}
      {!overviewOnly && <details className={styles.tools}><summary>Business tools</summary>
        <Link href="/dashboard/reviews">Review center</Link>
        {plan !== 'starter' && locations.length > 0 && <Link href="/dashboard/competitors">Competitors</Link>}
        <Link href="/dashboard/tap">Tap placements</Link>
        <Link href="/dashboard/dot">Dot devices</Link>
        <Link href="/dashboard/playbook">Procedure library</Link>
        <Link href="/dashboard/playbook?view=review">Needs action {pendingReviewCount || ''}</Link>
        <Link href="/dashboard/playbook?view=tasks">Team tasks</Link>
        <Link href="/dashboard/feedback-demo">Feedback demo</Link>
        {recruiting && <Link href="/dashboard/applicants">Applicants</Link>}
        <a href="mailto:support@replova.app">Contact support</a>
      </details>}
      </div>
      <div className={styles.accountArea} ref={accountMenuRef}>
        <div id="dashboard-account-menu" className={styles.accountMenu} role="menu" data-open={accountMenuOpen}
          aria-hidden={!accountMenuOpen} inert={!accountMenuOpen} onClick={() => setAccountMenuOpen(false)}>
          <Link href={overviewOnly ? '#overview' : '/dashboard/billing'} role="menuitem" aria-disabled={overviewOnly}
            onNavigate={event => { event.preventDefault(); if (!overviewOnly) navigate('/dashboard/billing') }}>
            <IconCard s={16} /><span>Billing</span>
          </Link>
          <Link href={overviewOnly ? '#overview' : shared('/dashboard/settings')} role="menuitem" aria-disabled={overviewOnly}
            onNavigate={event => { event.preventDefault(); if (!overviewOnly) navigate(shared('/dashboard/settings')) }}>
            <IconCog s={16} /><span>Settings</span>
          </Link>
          <button type="button" role="menuitem" onClick={handleSignOut} disabled={overviewOnly}>
            <IconSignOut s={16} /><span>Sign out</span>
          </button>
        </div>
        <button ref={accountTrigger} aria-controls="dashboard-account-menu"
          type="button"
          className={styles.userFooter}
          aria-label="Open account menu"
          aria-haspopup="menu"
          aria-expanded={accountMenuOpen}
          onClick={() => setAccountMenuOpen((open) => !open)}
        >
          {avatarUrl ? (
            // User avatars can be hosted on arbitrary OAuth provider domains.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarUrl} alt="" className={styles.avatar} />
          ) : (
            <span className={styles.avatarFallback} aria-hidden="true">
              {initials}
            </span>
          )}
          <span className={styles.userCopy}>
            <strong>{displayName || restaurantName}</strong>
            <small>{userEmail}</small>
          </span>
          <Chevron down={accountMenuOpen} />
        </button>
      </div>
    </aside>
  )
}
