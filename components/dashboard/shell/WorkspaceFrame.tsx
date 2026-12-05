'use client'

import dynamic from 'next/dynamic'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { DemoProduct } from '@/lib/homeDemo'
import type { ChatWorkspace } from '@/components/marketing/DemoChat'
import type { Plan } from '@/lib/planLimits'
import DashboardHeader from './DashboardHeader'
import { ReplovaLoading } from '@/components/brand/ReplovaLoading'
import { dashboardPageLabel, DashboardNavigation, PanelTransition } from './DashboardNavigation'
import { FilterMenus } from '@/components/dashboard/workspace/FilterMenus'
import { PlaybookNavigation, isPlaybookPage } from './PlaybookNavigation'
import styles from './DashboardShell.module.css'

const Chat = dynamic(() => import('@/components/marketing/DemoChat').then(module => module.DemoChat))
const compactQuery = '(max-width: 1099px)'
function subscribe(listener: () => void) {
  const media = matchMedia(compactQuery)
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}

const railPreference = 'replova-navigation-collapsed'
function subscribeRail(listener: () => void) {
  window.addEventListener('storage', listener)
  window.addEventListener(railPreference, listener)
  return () => {
    window.removeEventListener('storage', listener)
    window.removeEventListener(railPreference, listener)
  }
}
function readRail() {
  try { return localStorage.getItem(railPreference) === 'true' } catch { return false }
}

type Props = {
  children: ReactNode
  sidebar: ReactNode
  workspaceName: string
  breadcrumbLocation?: string
  product: DemoProduct
  pathname?: string
  activePath?: string
  primary?: boolean
  filterPending?: boolean
  plan?: Plan
  workspace?: ChatWorkspace
  identity?: string
  overviewDemo?: boolean
}

export default function WorkspaceFrame({ children, sidebar, workspaceName, breadcrumbLocation, product, pathname, activePath, primary, filterPending, plan, workspace, identity, overviewDemo }: Props) {
  const narrowViewport = useSyncExternalStore(subscribe, () => matchMedia(compactQuery).matches, () => false)
  const compact = Boolean(workspace || primary) && narrowViewport
  const [desktopChat, setDesktopChat] = useState(false)
  const [hasOpenedChat, setHasOpenedChat] = useState(pathname === '/dashboard/assistant')
  const [sheet, setSheet] = useState<'navigation' | 'chat' | null>(null)
  const [sampleCollapsed, setSampleCollapsed] = useState(false)
  const savedCollapsed = useSyncExternalStore(subscribeRail, readRail, () => false)
  const collapsed = workspace ? savedCollapsed : sampleCollapsed
  const fullChat = pathname === '/dashboard/assistant'
  const conversationPage = fullChat && Boolean(workspace) && plan !== 'starter'
  const chatOpen = fullChat || (compact ? sheet === 'chat' : desktopChat)
  const navOpen = compact && sheet === 'navigation'
  const currentPath = activePath ?? pathname ?? ''
  const sideOnly = currentPath === '/dashboard/billing' || currentPath.startsWith('/dashboard/settings')
  const navigationCollapsed = collapsed && !compact
  const navHidden = compact && !navOpen
  const showTopTabs = Boolean(primary && compact && !navOpen && !sideOnly && !workspace)
  const liveWorkspace = Boolean(workspace)
  const scroller = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (!pathname) return
    if (window.location.hash) return
    scroller.current?.scrollTo({ top:0, behavior:'instant' })
    if (liveWorkspace) window.scrollTo({ top:0, behavior:'instant' })
  }, [activePath, pathname, narrowViewport, liveWorkspace])
  const panel = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const navTrigger = useRef<HTMLButtonElement>(null)
  const preview = !workspace
  const navigationPanel = useRef<HTMLDivElement>(null)
  function toggleRail() {
    if (preview) setSampleCollapsed(!collapsed)
    else {
      try { localStorage.setItem(railPreference, String(!collapsed)) } catch { return }
      window.dispatchEvent(new Event(railPreference))
    }
  }
  useEffect(() => {
    if (navOpen) navigationPanel.current?.focus({ preventScroll: true })
    function closeNavigation() { setSheet(null) }
    window.addEventListener('replova:close-navigation', closeNavigation)
    return () => window.removeEventListener('replova:close-navigation', closeNavigation)
  }, [navOpen])
  function closeChat() {
    if (compact) setSheet(null)
    else setDesktopChat(false)
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }
  function toggleChat() {
    if (chatOpen) { closeChat(); return }
    setHasOpenedChat(true)
    window.dispatchEvent(new Event('replova:close-feedback-recovery'))
    if ((workspace || primary) && matchMedia(compactQuery).matches) setSheet('chat')
    else setDesktopChat(true)
    requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }))
  }
  useEffect(() => {
    function close() { setSheet(null); setDesktopChat(false) }
    window.addEventListener('replova:close-assistant', close)
    return () => window.removeEventListener('replova:close-assistant', close)
  }, [])
  useEffect(() => {
    if (!liveWorkspace || !compact || !sheet) return
    const original = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const viewport = window.visualViewport
    const root = frame.current
    const resize = () => {
      root?.style.setProperty('--sheet-height', (viewport?.height ?? innerHeight) + 'px')
      root?.style.setProperty('--sheet-top', (viewport?.offsetTop ?? 0) + 'px')
    }
    resize()
    viewport?.addEventListener('resize', resize)
    viewport?.addEventListener('scroll', resize)
    return () => {
      document.body.style.overflow = original
      viewport?.removeEventListener('resize', resize)
      viewport?.removeEventListener('scroll', resize)
    }
  }, [liveWorkspace, compact, sheet])
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
      if (preview && !sheet && !frame.current?.contains(document.activeElement)) return
      if (navOpen) { setSheet(null); requestAnimationFrame(() => navTrigger.current?.focus()); return }
      if (chatOpen && !fullChat) {
        if (compact) setSheet(null)
        else setDesktopChat(false)
        requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [chatOpen, compact, fullChat, navOpen, preview, sheet])

  const embeddedContent = preview && !overviewDemo
  const Content = embeddedContent ? 'div' : 'main'
  return <div ref={frame} className={`app workspace-design ${preview ? styles.previewShell : ''} ${styles.shell}`}
    data-overview-demo={overviewDemo || undefined} data-conversation={fullChat && !conversationPage || undefined}
    data-reference-dashboard={primary || undefined} data-assistant-open={chatOpen && !conversationPage} data-navigation-collapsed={navigationCollapsed}>
    <div ref={navigationPanel} tabIndex={-1} role={navOpen ? "dialog" : undefined} aria-label={navOpen ? "Workspace navigation" : undefined} aria-modal={navOpen || undefined} id="dashboard-navigation" data-part="navigation" className={`${styles.navigationSlot} ${navOpen ? styles.navigationOpen : ''}`}
      inert={navHidden} aria-hidden={navHidden}
      onKeyDown={event => {
        if (!navOpen || event.key !== 'Tab' || document.querySelector('dialog[open]')) return
        const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:enabled, a[href], select, summary')]
          .filter(item => item.checkVisibility() && !item.closest('[inert]'))
        const first = controls[0], last = controls.at(-1)
        if (event.shiftKey && (document.activeElement === first || document.activeElement === navigationPanel.current)) {
          event.preventDefault()
          last?.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first?.focus()
        }
      }}
      onClick={event => {
        const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]')
        if (compact && (link || (event.target as Element).closest('[data-close-navigation]'))) setSheet(null)
        if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        const destination = new URL(link.href)
        if (destination.origin !== window.location.origin || !destination.pathname.startsWith('/dashboard') || destination.hash) return
        scroller.current?.scrollTo({ top:0, behavior:'instant' })
        if (liveWorkspace) window.scrollTo({ top:0, behavior:'instant' })
      }}
      onChange={event => { if (compact && event.target instanceof HTMLSelectElement) setSheet(null) }}>
      {navOpen && <button className={styles.drawerClose} onClick={() => { setSheet(null); requestAnimationFrame(() => navTrigger.current?.focus()) }} aria-label="Close navigation">×</button>}{sidebar}</div>
    <section ref={scroller} data-part="center" className={styles.workspace} inert={filterPending || navOpen || compact && sheet === 'chat'} aria-busy={filterPending || undefined}>
      <DashboardHeader workspaceName={primary ? breadcrumbLocation ?? workspaceName : workspaceName} pathname={currentPath || undefined} primary={primary} product={product} plan={plan}
        trigger={trigger} navTrigger={navTrigger} navigationOpen={navOpen} navigationCollapsed={navigationCollapsed} assistantOpen={chatOpen} sideOnly={sideOnly}
        onNavigationToggle={() => setSheet(navOpen ? null : 'navigation')}
        onNavigationCollapseToggle={toggleRail} onAssistantToggle={toggleChat} />
      {primary && <div className={styles.topTabs} data-open={showTopTabs} inert={!showTopTabs} aria-hidden={!showTopTabs}>
        <div><DashboardNavigation variant="top" /></div>
      </div>}
      {liveWorkspace && pathname && isPlaybookPage(pathname) && <PlaybookNavigation pathname={pathname} />}
      {primary && activePath && activePath !== pathname && !filterPending && <div className={styles.navigationPending} data-tabs={showTopTabs} data-side-only={sideOnly}>
        <ReplovaLoading label={`Loading ${dashboardPageLabel(activePath)}`} delay={200} />
      </div>}
      <Content className={`${embeddedContent ? '' : 'main'} ${styles.contentFrame}`} id={embeddedContent ? 'demo-work' : 'main-content'}>{primary ? <PanelTransition pathname={pathname!}><FilterMenus>{children}</FilterMenus></PanelTransition> : children}</Content>
    </section>
    <div ref={panel} id="ask-replova-panel" data-part="assistant" className={styles.assistantSlot} data-open={chatOpen && !conversationPage} data-sheet={sheet === 'chat'}
      role={compact && chatOpen && !fullChat ? 'dialog' : undefined} aria-modal={compact && chatOpen && !fullChat || undefined}
      aria-label="Ask Replova AI" tabIndex={-1} inert={conversationPage || !chatOpen || navOpen} aria-hidden={conversationPage || !chatOpen || navOpen}
      onKeyDown={event => {
        if (!compact || fullChat || event.key !== 'Tab') return
        const items = event.currentTarget.querySelectorAll<HTMLElement>('button:enabled,textarea,[tabindex="0"]')
        const first = items[0], last = items[items.length - 1]
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last?.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }}>
      {!conversationPage && (fullChat || hasOpenedChat) && <Chat key={identity} product={product} workspace={workspace} onClose={fullChat ? undefined : closeChat} publicPreview={overviewDemo} />}
    </div>
    {filterPending && <div className={styles.filterOverlay} data-dashboard-loading="center">
      <ReplovaLoading label={`Loading ${dashboardPageLabel(pathname ?? '')} results`} delay={200} />
    </div>}
    {compact && sheet && <button type="button" className={styles.backdrop} aria-label="Close open panel"
      onClick={() => { if (sheet === 'chat') closeChat(); else { setSheet(null); requestAnimationFrame(() => navTrigger.current?.focus()) } }} />}
  </div>
}
