'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import WorkspaceFrame from '@/components/dashboard/shell/WorkspaceFrame'
import { DashboardNavigation, WorkspaceNavigation } from '@/components/dashboard/shell/DashboardNavigation'
import sidebar from '@/app/dashboard/DashboardSidebar.module.css'
import '@/app/dashboard/dashboard-typography.css'
import styles from './FeedbackDashboard.module.css'

export function FeedbackDashboard({ views }: { views: Record<string,ReactNode> }) {
  const [page, setPage] = useState('/dashboard')
  const frame = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = frame.current
    if (!el) return
    const size = () => el.style.setProperty('--preview-scale', String(el.clientWidth / 1520))
    size()
    const resize = new ResizeObserver(size)
    resize.observe(el)
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      if (el.dataset.enter === 'waiting')
        el.dataset.enter = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'done' : 'true'
      observer.disconnect()
    }, { threshold:.1 })
    observer.observe(el)
    return () => { resize.disconnect(); observer.disconnect() }
  }, [])
  function navigate(href: string) {
    const path = href.split('?')[0]
    if (Object.hasOwn(views,path)) setPage(path)
  }

  const navigation = <aside className={sidebar.sidebar}>
    <div className={sidebar.brand}><ReplovaLogo height={30} eager /></div>
    <DashboardNavigation variant="side" />
    <div className={styles.identity}>
      <span aria-hidden="true">DW</span><div><strong>Demo workspace</strong><small>Sample data</small></div>
    </div>
  </aside>
  function finishIntro(element: HTMLElement) {
    element.dataset.enter = 'done'
  }
  return <div className={`feedback-demo dashboard-typography ${styles.preview}`} data-preview="" data-enter="waiting"
    ref={frame} role="region" aria-label="Interactive product demo"
    onAnimationEnd={event => {
      if (event.target instanceof HTMLElement && event.target.hasAttribute('data-assistant-open'))
        finishIntro(event.currentTarget)
    }}
    onFocusCapture={event => finishIntro(event.currentTarget)}
    onPointerDownCapture={event => finishIntro(event.currentTarget)}>
    <div className={styles.stage}>
      <WorkspaceNavigation.Provider value={{ active:page, scope:'', filterPending:false, preview:true, navigate, filter:navigate }}>
        <WorkspaceFrame sidebar={navigation} workspaceName="Demo workspace" breadcrumbLocation="Demo workspace"
          product="Dot" pathname={page} activePath={page} primary>
          {views[page]}
        </WorkspaceFrame>
      </WorkspaceNavigation.Provider>
    </div>
  </div>
}
