'use client'
import { useState, useSyncExternalStore } from 'react'
import { useHydrated } from '@/components/dashboard/useHydrated'
import Link from 'next/link'
import type { Run } from '@/lib/operationalAgents'
import { DirectorySection } from '@/components/dashboard/workspace/WorkspaceDirectory'
import styles from './Agents.module.css'
type Row = { id: string; name: string; purpose: string; kind: string; status: string; approval: string; last?: Run }
const memory = new Map<string, string>()
function subscribe(notify: () => void) {
  window.addEventListener('storage', notify)
  window.addEventListener('replova-agent-stars', notify)
  return () => {
    window.removeEventListener('storage', notify)
    window.removeEventListener('replova-agent-stars', notify)
  }
}
export default function Directory({ rows, storageKey }: { rows: Row[]; storageKey: string }) {
  const [query, search] = useState(''),
    [kind, filter] = useState('All types'),
    [only, showStarred] = useState(false)
  const kinds = [...new Set(rows.map(row => row.kind))]
  const ready = useHydrated()
  const saved = useSyncExternalStore(
    subscribe,
    () => {
      if (memory.has(storageKey)) return memory.get(storageKey)!
      try {
        return localStorage.getItem(storageKey) ?? '[]'
      } catch {
        return '[]'
      }
    },
    () => '[]',
  )
  let stars: string[] = []
  try {
    const parsed = JSON.parse(saved)
    if (Array.isArray(parsed)) stars = parsed.filter((s) => typeof s === 'string')
  } catch {}
  function toggle(id: string) {
    const next = stars.includes(id) ? stars.filter((k) => k !== id) : [...stars, id]
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      memory.delete(storageKey)
    } catch {
      memory.set(storageKey, JSON.stringify(next))
    }
    window.dispatchEvent(new Event('replova-agent-stars'))
  }
  const visible = rows.filter(
    (r) =>
      (!only || stars.includes(r.id)) &&
      (kind === 'All types' || r.kind === kind) &&
      (r.name + ' ' + r.kind + ' ' + r.status).toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <>
      <div className={styles.modeTabs} aria-label="Agent views">
        <button type="button" aria-pressed={!only} onClick={() => showStarred(false)}>All systems</button>
        <button type="button" aria-pressed={only} onClick={() => showStarred(true)}>Starred</button>
      </div>
      {!only && stars.length > 0 && (
        <section className={styles.starred} aria-label="Starred agents">
          {rows.filter(row => stars.includes(row.id)).map(row => (
            <Link key={row.id} href={'/dashboard/agents/' + row.id}>
              <small>{row.kind}</small><strong>{row.name}</strong>
            </Link>
          ))}
        </section>
      )}
      <DirectorySection title="Agent directory" tools={
        <div className={styles.directoryFilters}>
          <input type="search" aria-label="Search agents" placeholder="Search agents…" value={query}
            onChange={event => search(event.target.value)} />
          <select aria-label="Execution type" value={kind} onChange={event => filter(event.target.value)}>
            {['All types', ...kinds].map(k => <option key={k}>{k}</option>)}
          </select>
        </div>
      }>
        <div className={styles.columnHead} aria-hidden="true"><span>System</span><span>Type and approval</span><span>Last execution</span></div>
        <ul className={styles.directoryList}>
          {visible.map(row => (
            <li key={row.id} className={styles.directoryRow}>
              <div className={styles.system}>
                <button type="button" disabled={!ready} aria-label={'Star ' + row.name}
                  aria-pressed={stars.includes(row.id)} onClick={() => toggle(row.id)}>
                  {stars.includes(row.id) ? '★' : '☆'}
                </button>
                <div><Link href={'/dashboard/agents/' + row.id}>{row.name}</Link><small title={row.purpose}>{row.purpose}</small></div>
              </div>
              <div>{row.kind}<small>{row.approval}</small></div>
              <div>
                <strong>{row.status}</strong>
                {row.last ? (
                  <small><Link href={row.last.href}>{row.last.status}</Link>{' · '}
                    {(row.last.event || row.last.start)?.slice(0, 10) || 'Time unavailable'}
                  </small>
                ) : <small>No recorded executions</small>}
                {row.last?.result && <small className={styles.preview} title={row.last.result}>{row.last.result}</small>}
              </div>
            </li>
          ))}
        </ul>
        {!visible.length && <p className={styles.empty}>No matching agents.</p>}
      </DirectorySection>
    </>
  )
}
