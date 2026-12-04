'use client'

import { useContext, useEffect, useRef, type ReactNode } from 'react'
import { WorkspaceNavigation } from '@/components/dashboard/shell/DashboardNavigation'
import styles from './WorkspaceViews.module.css'

export function DashboardFilters({ path, card, children, preferenceKey }: { path: string; card?: string; children: ReactNode; preferenceKey?: string }) {
  const { filter, filterPending, loadingCard } = useContext(WorkspaceNavigation)
  const form = useRef<HTMLFormElement>(null)
  const inputName = useRef('')
  useEffect(() => {
    const element = form.current
    function submit(event: Event) {
      inputName.current = (event as CustomEvent<string>).detail
      element?.requestSubmit()
    }
    element?.addEventListener('dashboard-filter-submit', submit)
    return () => element?.removeEventListener('dashboard-filter-submit', submit)
  }, [])
  return <form ref={form} className={styles.filtersForm} action={path} aria-busy={filterPending && (!loadingCard || loadingCard === card)} onSubmit={event => {
    event.preventDefault()
    const query = new URLSearchParams()
    for (const [name, value] of new FormData(event.currentTarget)) if (value) query.set(name, String(value))
    if (preferenceKey) {
      document.cookie = preferenceKey + '=' + encodeURIComponent(query.toString()) + '; Path=/dashboard; SameSite=Lax; Max-Age=2592000' + (location.protocol === 'https:' ? '; Secure' : '')
    }
    const source = (event.nativeEvent as SubmitEvent).submitter
    const local = ['sort','written','search','department','mentions'].includes(inputName.current) || source?.closest('[data-card-filter]')
    inputName.current = ''
    filter(path + (query.size ? '?' + query : ''), local ? card : undefined)
  }} onKeyDown={event => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement) || event.target.name !== 'search') return
    event.preventDefault()
    inputName.current = 'search'
    event.currentTarget.requestSubmit()
  }} onChange={event => {
    const input = event.target
    if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement)) return
    if (input.matches('input[type=checkbox]')) {
      inputName.current = input.name
      event.currentTarget.requestSubmit()
    }
  }}>
    {children}
  </form>
}
