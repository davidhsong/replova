'use client'

import { useRouter } from 'next/navigation'
import { useTransition, type ReactNode } from 'react'
import { ReplovaLoading } from '@/components/brand/ReplovaLoading'
import styles from './WorkspaceViews.module.css'

export function DashboardFilters({ path, children }: { path: string; children: ReactNode }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  return <form className={styles.filtersForm} action={path} aria-busy={pending} onSubmit={event => {
    event.preventDefault()
    const query = new URLSearchParams()
    for (const [name, value] of new FormData(event.currentTarget)) if (value) query.set(name, String(value))
    startTransition(() => router.push(path + (query.size ? '?' + query : ''), { scroll: false }))
  }} onChange={event => {
    const input = event.target
    if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement)) return
    if (input.name === 'range') {
      const picker = event.currentTarget.querySelector<HTMLDetailsElement>('[data-date-range]')
      if (input.value === 'custom') {
        if (picker) {
          picker.open = true
          picker.querySelector('input')?.focus()
        }
        return
      }
      if (picker) picker.open = false
      for (const name of ['start','end']) {
        const date = event.currentTarget.elements.namedItem(name)
        if (date instanceof HTMLInputElement) date.value = ''
      }
    }
    if (input.matches('select,input[type=checkbox]')) event.currentTarget.requestSubmit()
  }}>
    {children}
    {pending && <div className={styles.filterPending}><ReplovaLoading delay={200} label="Loading results…" /></div>}
  </form>
}
