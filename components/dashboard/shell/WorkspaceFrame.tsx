'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { DemoProduct } from '@/lib/homeDemo'
import type { Plan } from '@/lib/planLimits'
import DashboardHeader from './DashboardHeader'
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
  product: DemoProduct
  pathname?: string
  plan?: Plan
  workspace?: { id: string; location: string | null }
  identity?: string
}

export default function WorkspaceFrame({ children, sidebar, workspaceName, product, pathname, plan, workspace, identity }: Props) {
  const narrowViewport = useSyncExternalStore(subscribe, () => matchMedia(compactQuery).matches, () => false)
  const compact = Boolean(workspace) && narrowViewport
  const [desktopChat, setDesktopChat] = useState(true)
  const [sheet, setSheet] = useState<'navigation' | 'chat' | null>(null)
  const [collapsed, setCollapsed] = useState(false)
  const chatOpen = compact ? sheet === 'chat' : desktopChat
  const navOpen = compact && sheet === 'navigation'
  const panel = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const navTrigger = useRef<HTMLButtonElement>(null)
  const preview = !workspace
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
    if (!compact || !sheet) return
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
  }, [compact, sheet])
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

  const Content = preview ? 'div' : 'main'
  return <div ref={frame} className={`${preview ? styles.previewShell : 'app'} ${styles.shell}`}
    data-assistant-open={chatOpen} data-navigation-collapsed={collapsed}>
    <div id="dashboard-navigation" data-part="navigation" className={`${styles.navigationSlot} ${navOpen ? styles.navigationOpen : ''}`}
      inert={compact && !navOpen} aria-hidden={compact && !navOpen}
      onClick={event => { if ((event.target as Element).closest('a,[data-close-navigation]') && compact) setSheet(null) }}
      onChange={() => { if (compact) setSheet(null) }}>{sidebar}</div>
    <section data-part="center" className={styles.workspace}>
      <DashboardHeader workspaceName={workspaceName} pathname={pathname} product={product} plan={plan}
        trigger={trigger} navTrigger={navTrigger} navigationOpen={navOpen} navigationCollapsed={collapsed} assistantOpen={chatOpen}
        onNavigationToggle={() => setSheet(navOpen ? null : 'navigation')}
        onNavigationCollapseToggle={() => setCollapsed(!collapsed)} onAssistantToggle={toggleChat} />
      <Content className={`${preview ? '' : 'main'} ${styles.contentFrame}`} id={preview ? 'demo-work' : 'main-content'}>{children}</Content>
    </section>
    <div ref={panel} id="ask-replova-panel" data-part="assistant" className={styles.assistantSlot} data-open={chatOpen} data-sheet={sheet === 'chat'}
      role={compact && chatOpen ? 'dialog' : undefined} aria-modal={compact && chatOpen || undefined}
      aria-label="Ask Replova AI" tabIndex={-1} inert={!chatOpen} aria-hidden={!chatOpen}
      onKeyDown={event => {
        if (!compact || event.key !== 'Tab') return
        const items = event.currentTarget.querySelectorAll<HTMLElement>('button:enabled,textarea,[tabindex="0"]')
        const first = items[0], last = items[items.length - 1]
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last?.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }}>
      <Chat key={identity} product={product} workspace={workspace} onClose={closeChat} />
    </div>
    {compact && sheet && <button type="button" className={styles.backdrop} aria-label="Close open panel"
      onClick={() => { if (chatOpen) closeChat(); else { setSheet(null); navTrigger.current?.focus() } }} />}
  </div>
}
