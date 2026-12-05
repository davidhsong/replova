import Link from 'next/link'
import type { ReactNode } from 'react'
import styles from './WorkspaceDirectory.module.css'

type View = { href: string; label: string; current?: boolean }

export function DirectoryViews({ label, views }: { label: string; views: View[] }) {
  return (
    <nav className={styles.views} aria-label={label}>
      {views.map(view => (
        <Link key={view.href} href={view.href} aria-current={view.current ? 'page' : undefined}>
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
