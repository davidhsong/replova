'use client'

import { useContext, useEffect, useRef, useState } from 'react'
import { primaryPages, WorkspaceNavigation } from './DashboardNavigation'
import styles from './WorkspaceSearch.module.css'

export function WorkspaceSearch({ locations }: { locations: { id: string; name: string }[] }) {
  const { scope, navigate } = useContext(WorkspaceNavigation)
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const search = query.trim().toLowerCase()
  const destinations = [
    ...primaryPages.map(([path, name]) => ({ name, href: path + scope, group: 'Workspace' })),
    ...[['Business knowledge','/dashboard/knowledge'], ['Operational agents','/dashboard/agents'], ['Procedure library','/dashboard/playbook'], ['Workflows','/dashboard/workflows'], ['Settings','/dashboard/settings'], ['Billing','/dashboard/billing']]
      .map(([name, href]) => ({ name, href: href === '/dashboard/workflows' ? href + scope : href, group: 'Workspace' })),
    ...locations.map(({ id, name }) => {
      const params = new URLSearchParams(scope)
      params.set('location', id)
      return { name, href: '/dashboard?' + params, group: 'Locations' }
    }),
  ].filter(item => item.name.toLowerCase().includes(search))
  if (search) {
    const params = new URLSearchParams(scope)
    params.set('search', query.trim())
    destinations.push({ name: 'Search feedback for “' + query.trim() + '”', href: '/dashboard/feedback?' + params, group: 'Feedback' })
  }
  function open() {
    setQuery('')
    setIndex(0)
    dialog.current?.showModal()
    input.current?.focus()
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !event.repeat) {
        event.preventDefault()
        if (dialog.current?.open) dialog.current.close()
        else open()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  function select(href: string) {
    dialog.current?.close()
    window.dispatchEvent(new Event('replova:close-navigation'))
    navigate(href)
  }
  return <>
    <button className={styles.trigger} type="button" onClick={open} aria-label="Search workspace" title="Search workspace (Ctrl or Command + K)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6" /><path d="m15 15 5 5" /></svg>
    </button>
    <dialog className={styles.dialog} ref={dialog} aria-label="Search workspace" onClick={e => { if (e.target === e.currentTarget) dialog.current?.close() }}>
      <div className={styles.box}>
        <input ref={input} value={query} role="combobox" aria-label="Find a page, location or feedback" aria-expanded="true" aria-controls="workspace-results"
          aria-activedescendant={destinations[index] ? 'workspace-result-' + index : undefined} placeholder="Find a page, location or feedback…"
          onChange={e => { setQuery(e.target.value); setIndex(0) }}
          onKeyDown={e => {
            if (e.key === 'Enter' && destinations[index]) { e.preventDefault(); select(destinations[index].href) }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const next = (index + (e.key === 'ArrowDown' ? 1 : -1) + destinations.length) % destinations.length
              setIndex(next)
              document.getElementById('workspace-result-' + next)?.scrollIntoView({ block: 'nearest' })
            }
          }} />
        <div role="listbox" id="workspace-results" aria-label="Search results">
          {destinations.map(({ href, name, group }, i) => <button type="button" key={group + href} role="option" tabIndex={-1} aria-selected={i === index}
            id={'workspace-result-' + i} onMouseEnter={() => setIndex(i)} onClick={() => select(href)}><span>{name}</span><small>{group}</small></button>)}
        </div>
        <button type="button" className={styles.close} onClick={() => dialog.current?.close()}>Close search</button>
      </div>
    </dialog>
  </>
}
