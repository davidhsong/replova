'use client'

import { useContext, type ReactNode } from 'react'
import { WorkspaceNavigation } from '@/components/dashboard/shell/DashboardNavigation'
import styles from './WorkspaceViews.module.css'

export function DashboardFilters({ path, children }: { path: string; children: ReactNode }) {
  const { filter, filterPending } = useContext(WorkspaceNavigation)
  return <form className={styles.filtersForm} action={path} aria-busy={filterPending} onSubmit={event => {
    event.preventDefault()
    const query = new URLSearchParams()
    for (const [name, value] of new FormData(event.currentTarget)) if (value) query.set(name, String(value))
    filter(path + (query.size ? '?' + query : ''))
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
  </form>
}
