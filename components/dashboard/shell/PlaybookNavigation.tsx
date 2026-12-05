'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import styles from './DashboardShell.module.css'

const tabs = [
  ['/dashboard/playbooks', '', 'Business playbooks'],
  ['/dashboard/playbook', '', 'Procedure library'],
  ['/dashboard/playbook', 'view=review', 'Review suggestions'],
  ['/dashboard/playbook', 'view=tasks', 'Team tasks'],
  ['/dashboard/playbooks', 'view=plans', 'Corrective plans'],
  ['/dashboard/playbooks', 'legacy=1', 'Provider history'],
] as const

export function isPlaybookPage(pathname: string) {
  return pathname === '/dashboard/playbooks' || pathname === '/dashboard/playbook' ||
    pathname.startsWith('/dashboard/playbooks/') || pathname.startsWith('/dashboard/playbook/')
}

export function playbookTab(pathname: string, params: Pick<URLSearchParams, 'get' | 'has'>) {
  const view = params.get('view')
  const active = pathname.startsWith('/dashboard/playbook/')
    ? 1
    : pathname === '/dashboard/playbook'
      ? view === 'review' ? 2 : view === 'tasks' ? 3 : 1
      : params.has('legacy') || pathname.startsWith('/dashboard/playbooks/') ? 5
        : view === 'plans' || ['plan','theme','status','polarity'].some(key => params.has(key)) ? 4 : 0
  return tabs[active][2]
}

export function PlaybookNavigation({ pathname }: { pathname: string }) {
  const params = useSearchParams()
  const active = playbookTab(pathname, params)
  return <nav className={styles.playbookTabs} aria-label="Playbook views">
    {tabs.map(([path, query, label]) => {
      const scope = new URLSearchParams(query)
      for (const key of ['location', 'range', 'start', 'end', 'product']) {
        const value = params.get(key)
        if (value) scope.set(key, value)
      }
      return <Link key={label} href={path + (scope.size ? '?' + scope : '')} aria-current={active === label ? 'page' : undefined}
        onNavigate={() => {
          document.querySelector('[data-part="center"]')?.scrollTo({ top: 0, behavior: 'instant' })
          window.scrollTo({ top: 0, behavior: 'instant' })
        }}>{label}</Link>
    })}
  </nav>
}
