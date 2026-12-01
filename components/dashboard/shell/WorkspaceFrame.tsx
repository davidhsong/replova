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
import styles from './DashboardShell.module.css'

const Chat = dynamic(() => import('@/components/marketing/DemoChat').then(module => module.DemoChat))
const compactQuery = '(max-width: 899px)'
function subscribe(listener: () => void) {
  const media = matchMedia(compactQuery)
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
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
  const [desktopChat, setDesktopChat] = useState(!overviewDemo)
  const [sheet, setSheet] = useState<'navigation' | 'chat' | null>(null)
  const [collapsed, setCollapsed] = useState(Boolean(overviewDemo))
  const [revealed, setRevealed] = useState(!overviewDemo)
  const chatOpen = compact ? sheet === 'chat' : desktopChat
  const navOpen = compact && sheet === 'navigation'
  const currentPath = activePath ?? pathname ?? ''
  const sideOnly = currentPath === '/dashboard/billing' || currentPath.startsWith('/dashboard/settings')
  const navigationCollapsed = collapsed && !sideOnly
  const navHidden = compact ? !navOpen : Boolean(primary && navigationCollapsed)
  const showTopTabs = Boolean(primary && navHidden && !sideOnly && revealed)
  const liveWorkspace = Boolean(workspace)
  const scroller = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (!pathname) return
    scroller.current?.scrollTo({ top:0, behavior:'instant' })
    if (narrowViewport && liveWorkspace) window.scrollTo({ top:0, behavior:'instant' })
  }, [activePath, pathname, narrowViewport, liveWorkspace])
  const panel = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const navTrigger = useRef<HTMLButtonElement>(null)
  const preview = !workspace
  useEffect(() => {
    if (!overviewDemo || !frame.current) return
    let sidebarTimer: ReturnType<typeof setTimeout>
    let assistantTimer: ReturnType<typeof setTimeout>
    const reveal = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      reveal.disconnect()
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setCollapsed(false)
        setDesktopChat(true)
        setRevealed(true)
        return
      }
      sidebarTimer = setTimeout(() => setCollapsed(false), 480)
      assistantTimer = setTimeout(() => {
        setDesktopChat(true)
        setRevealed(true)
      }, 980)
    }, {threshold:.12})
    reveal.observe(frame.current)
    return () => { reveal.disconnect(); clearTimeout(sidebarTimer); clearTimeout(assistantTimer) }
  }, [overviewDemo])
  function closeChat() {
    if (compact) setSheet(null)
    else setDesktopChat(false)
    trigger.current?.focus({ preventScroll: true })
  }
  function toggleChat() {
    if (chatOpen) { closeChat(); return }
    window.dispatchEvent(new Event('replova:close-feedback-recovery'))
    if (compact) setSheet('chat')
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
      if (event.key !== 'Escape') return
      if (preview && !sheet && !frame.current?.contains(document.activeElement)) return
      if (navOpen) { setSheet(null); navTrigger.current?.focus(); return }
      if (chatOpen) {
        if (compact) setSheet(null)
        else setDesktopChat(false)
        trigger.current?.focus({ preventScroll: true })
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [chatOpen, compact, navOpen, preview, sheet])

  const embeddedContent = preview && !overviewDemo
  const Content = embeddedContent ? 'div' : 'main'
  return <div ref={frame} className={`app ${preview ? styles.previewShell : ''} ${styles.shell}`}
    data-overview-demo={overviewDemo || undefined}
    data-reference-dashboard={primary || undefined} data-assistant-open={chatOpen} data-navigation-collapsed={navigationCollapsed}>
    <div id="dashboard-navigation" data-part="navigation" className={`${styles.navigationSlot} ${navOpen ? styles.navigationOpen : ''}`}
      inert={filterPending || navHidden} aria-hidden={navHidden}
      onClick={event => { if ((event.target as Element).closest('a,[data-close-navigation]') && compact) setSheet(null) }}
      onChange={() => { if (compact) setSheet(null) }}>{sidebar}</div>
    <section ref={scroller} data-part="center" className={styles.workspace} inert={filterPending} aria-busy={filterPending || undefined}>
      <DashboardHeader workspaceName={primary ? breadcrumbLocation ?? workspaceName : workspaceName} pathname={currentPath || undefined} primary={primary} product={product} plan={plan}
        trigger={trigger} navTrigger={navTrigger} navigationOpen={navOpen} navigationCollapsed={navigationCollapsed} assistantOpen={chatOpen} sideOnly={sideOnly}
        onNavigationToggle={() => setSheet(navOpen ? null : 'navigation')}
        onNavigationCollapseToggle={() => setCollapsed(!collapsed)} onAssistantToggle={toggleChat} />
      {primary && <div className={styles.topTabs} data-open={showTopTabs} inert={!showTopTabs} aria-hidden={!showTopTabs}>
        <div><DashboardNavigation variant="top" /></div>
      </div>}
      {primary && activePath && activePath !== pathname && !filterPending && <div className={styles.navigationPending} data-tabs={showTopTabs} data-side-only={sideOnly}>
        <ReplovaLoading label={`Loading ${dashboardPageLabel(activePath)}`} delay={200} />
      </div>}
      <Content className={`${embeddedContent ? '' : 'main'} ${styles.contentFrame}`} id={embeddedContent ? 'demo-work' : 'main-content'}>{primary ? <PanelTransition pathname={pathname!}><FilterMenus>{children}</FilterMenus></PanelTransition> : children}</Content>
    </section>
    <div ref={panel} id="ask-replova-panel" data-part="assistant" className={styles.assistantSlot} data-open={chatOpen} data-sheet={sheet === 'chat'}
      role={compact && chatOpen ? 'dialog' : undefined} aria-modal={compact && chatOpen || undefined}
      aria-label="Ask Replova AI" tabIndex={-1} inert={filterPending || !chatOpen} aria-hidden={!chatOpen}
      onKeyDown={event => {
        if (!compact || event.key !== 'Tab') return
        const items = event.currentTarget.querySelectorAll<HTMLElement>('button:enabled,textarea,[tabindex="0"]')
        const first = items[0], last = items[items.length - 1]
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last?.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }}>
      <Chat key={identity} product={product} workspace={workspace} onClose={closeChat} publicPreview={overviewDemo} />
    </div>
    {filterPending && <div className={styles.filterOverlay}>
      <ReplovaLoading label={`Loading ${dashboardPageLabel(pathname ?? '')} results`} delay={200} />
    </div>}
    {compact && sheet && !filterPending && <button type="button" className={styles.backdrop} aria-label="Close open panel"
      onClick={() => { if (chatOpen) closeChat(); else { setSheet(null); navTrigger.current?.focus() } }} />}
  </div>
}
