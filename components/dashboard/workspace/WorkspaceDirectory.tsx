'use client'

import Link from 'next/link'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import styles from './WorkspaceDirectory.module.css'

type View = { href: string; label: string; current?: boolean }

export function DirectoryViews({ label, views, sliding }: { label: string; views: View[]; sliding?: boolean }) {
  const rail = useRef<HTMLElement>(null)
  const active = views.find(view => view.current)?.href
  useLayoutEffect(() => {
    const nav = rail.current
    if (!sliding || !nav) return
    const tab = nav.querySelector<HTMLElement>('[aria-current="page"]')
    if (!tab) { nav.removeAttribute('data-indicator'); return }
    const update = () => {
      nav.style.setProperty('--tab-x', tab.offsetLeft + 'px')
      nav.style.setProperty('--tab-width', tab.offsetWidth + 'px')
      nav.setAttribute('data-indicator', '')
    }
    update()
    const resize = new ResizeObserver(update)
    resize.observe(nav)
    nav.querySelectorAll('a').forEach(link => resize.observe(link))
    return () => resize.disconnect()
  }, [active, sliding])
  return (
    <nav ref={rail} className={styles.views} aria-label={label} data-sliding={sliding || undefined}>
      {sliding && <span className={styles.slider} aria-hidden="true" />}
      {views.map(view => (
        <Link key={view.label} href={view.href} scroll={sliding ? false : undefined} aria-current={view.current ? 'page' : undefined}>
          {view.label}
        </Link>
      ))}
    </nav>
  )
}

export function DirectorySection({ title, tools, children }: {
  title: string
  tools?: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-label={title} className={styles.directory}>
      {tools && <div className={styles.tools}>{tools}</div>}
      {children}
    </section>
  )
}

export function RecordPanel({ label, children }: { label: string; children: ReactNode }) {
  return <aside className={styles.panel} aria-label={label}>{children}</aside>
}
