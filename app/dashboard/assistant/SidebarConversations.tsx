'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { sidebarConversations } from './actions'
import styles from '../DashboardSidebar.module.css'

export function SidebarConversations({ pathname }: { pathname: string }) {
  const [threads, setThreads] = useState<Awaited<ReturnType<typeof sidebarConversations>>>([])
  useEffect(() => {
    let active = true
    function refresh() {
      void sidebarConversations().then(items => {
        if (active) setThreads(items)
      }).catch(() => {})
    }
    const timer = setTimeout(refresh, 0)
    window.addEventListener('replova:conversation-list', refresh)
    return () => {
      active = false
      clearTimeout(timer)
      window.removeEventListener('replova:conversation-list', refresh)
    }
  }, [])

  return (
    <nav className={styles.recents} aria-label="Recent conversations">
      <span className={styles.groupTitle}>Recent conversations</span>
      {threads.map(thread => (
        <Link key={thread.id} title={thread.title} href={'/dashboard/assistant?conversation=' + thread.id}
          onNavigate={event => {
            if (pathname !== '/dashboard/assistant') return
            event.preventDefault()
            window.dispatchEvent(new CustomEvent('replova:open-conversation', { detail: thread.id }))
          }}>
          <span aria-hidden="true">{thread.pinned ? '◆' : '·'}</span><span>{thread.title}</span>
        </Link>
      ))}
      <Link href="/dashboard/assistant?history=1" onNavigate={event => {
        if (pathname !== '/dashboard/assistant') return
        event.preventDefault()
        window.dispatchEvent(new Event('replova:conversation-history'))
      }}>View history</Link>
    </nav>
  )
}
