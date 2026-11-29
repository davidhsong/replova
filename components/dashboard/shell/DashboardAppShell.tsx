'use client'

import type { ReactNode } from 'react'
import { useEffect, useState, useRef } from 'react'
import dynamic from 'next/dynamic'
import { selectedProduct } from '@/lib/dashboardProduct'
import { usePathname, useSearchParams } from 'next/navigation'
import type { Plan } from '@/lib/planLimits'
const ChatPanel = dynamic(() => import('@/components/marketing/DemoChat').then(module => module.DemoChat))
import DashboardHeader from './DashboardHeader'
import styles from './DashboardShell.module.css'

type Props = {
  children: ReactNode
  sidebar: ReactNode
  workspaceId: string
  locationId: string | null
  userId: string
  workspaceName: string
  plan: Plan
}

export default function DashboardAppShell({ children, sidebar, workspaceName, workspaceId, userId, locationId, plan }: Props) {
  const [assistantOpen, setAssistantOpen] = useState(false)
  const pathname = usePathname()
  const product = selectedProduct(pathname, useSearchParams().get('product'))
  const [visitedChat,setVisitedChat] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLElement | null>(null)
  function closeAssistant() {
    setAssistantOpen(false)
    trigger.current?.focus()
  }
  useEffect(() => {
    if (assistantOpen) panel.current?.focus()
  }, [assistantOpen])
  const [navigationOpen, setNavigationOpen] = useState(false)
  const [compactNavigation, setCompactNavigation] = useState(false)
  const [navigationCollapsed, setNavigationCollapsed] = useState(false)

  useEffect(() => {
    const compactScreen = window.matchMedia('(max-width: 899px)')
    const syncNavigation = (event: MediaQueryListEvent | MediaQueryList) => {
      setCompactNavigation(event.matches)
    }

    const frame = window.requestAnimationFrame(() => syncNavigation(compactScreen))
    compactScreen.addEventListener('change', syncNavigation)
    return () => {
      window.cancelAnimationFrame(frame)
      compactScreen.removeEventListener('change', syncNavigation)
    }
  }, [])

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setNavigationOpen(false)
      if (panel.current?.getAttribute('aria-hidden') === 'false') closeAssistant()
    }

    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [])

  useEffect(() => {
    function closeAssistantForContextPanel() {
      setAssistantOpen(false)
    }

    window.addEventListener('replova:close-assistant', closeAssistantForContextPanel)
    return () => window.removeEventListener('replova:close-assistant', closeAssistantForContextPanel)
  }, [])

  useEffect(() => {
    const overlay = window.matchMedia('(max-width: 1439px)')
    const original = document.body.style.overflow
    const sync = () => { document.body.style.overflow = navigationOpen || (assistantOpen && overlay.matches) ? 'hidden' : original }
    sync()
    overlay.addEventListener('change', sync)
    return () => { overlay.removeEventListener('change', sync); document.body.style.overflow = original }
  }, [assistantOpen, navigationOpen])

  const overlayOpen = navigationOpen || assistantOpen

  return (
    <div
      className={`app ${styles.shell}`}
      data-assistant-open={assistantOpen}
      data-navigation-collapsed={navigationCollapsed}
    >
      <div
        id="dashboard-navigation"
        className={`${styles.navigationSlot} ${navigationOpen ? styles.navigationOpen : ''}`}
        aria-label="Application navigation"
        aria-hidden={compactNavigation && !navigationOpen}
        inert={compactNavigation && !navigationOpen ? true : undefined}
        onClickCapture={event => {
          if (event.target instanceof Element && event.target.closest('a')) {
            setNavigationOpen(false)
          }
        }}
      >
        <div onChange={event => {
          if (event.target instanceof HTMLSelectElement && event.target.getAttribute('aria-label') === 'Switch product') setNavigationOpen(false)
        }} className={styles.navigationInner}>{sidebar}</div>
      </div>

      <section className={styles.workspace}>
        <DashboardHeader
          workspaceName={workspaceName}
          plan={plan}
          pathname={pathname}
          navigationOpen={navigationOpen}
          navigationCollapsed={navigationCollapsed}
          assistantOpen={assistantOpen}
          onNavigationToggle={() => setNavigationOpen(open => !open)}
          onNavigationCollapseToggle={() => setNavigationCollapsed(collapsed => !collapsed)}
          onAssistantToggle={() => {
            if (assistantOpen) { closeAssistant(); return }
            trigger.current = document.activeElement as HTMLElement
            window.dispatchEvent(new CustomEvent('replova:close-feedback-recovery'))
            setVisitedChat(true)
            setNavigationOpen(false)
            setAssistantOpen(true)
          }}
        />
        <main id="main-content" className={`main ${styles.contentFrame}`}>
          {children}
        </main>
      </section>

      <div
        id="ask-replova-panel" ref={panel} tabIndex={-1}
        onKeyDown={event => {
          if (event.key !== 'Tab' || !window.matchMedia('(max-width: 1439px)').matches) return
          const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:enabled,input:enabled,[tabindex="0"]'))
          const first = items[0], last = items.at(-1)
          if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last?.focus() }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
        }}
        className={`${styles.assistantSlot} ${assistantOpen ? styles.assistantOpen : ''}`}
        aria-hidden={!assistantOpen}
        inert={!assistantOpen ? true : undefined}
        onClickCapture={event => {
          if (
            event.target instanceof Element &&
            event.target.closest('a') &&
            window.matchMedia('(max-width: 1439px)').matches
          ) {
            setAssistantOpen(false)
          }
        }}
      >
        {visitedChat && <ChatPanel key={[userId,workspaceId,locationId].join(':')} product={product} workspace={{id:workspaceId,location:locationId}} onClose={closeAssistant} />}
      </div>

      {overlayOpen ? (
        <button
          type="button"
          className={styles.backdrop}
          aria-label="Close open panel"
          onClick={() => {
            setNavigationOpen(false)
            if (assistantOpen) closeAssistant()
          }}
        />
      ) : null}
    </div>
  )
}
