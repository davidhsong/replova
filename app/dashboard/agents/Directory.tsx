'use client'
import { useState, useSyncExternalStore } from 'react'
import { useHydrated } from '@/components/dashboard/useHydrated'
import Link from 'next/link'
import type { Run } from '@/lib/operationalAgents'
import styles from './Agents.module.css'
type Row = { id: string; name: string; kind: string; status: string; approval: string; last?: Run }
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
      <div className={styles.filters}>
        <input
          type="search"
          aria-label="Search agents"
          placeholder="Search agents…"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Execution type" value={kind} onChange={(e) => filter(e.target.value)}>
          {['All types', ...rows.map((r) => r.kind)].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button aria-pressed={only} onClick={() => showStarred(!only)}>
          Starred
        </button>
      </div>
      <div className={styles.list}>
        {visible.map((r) => (
          <article key={r.id} className={styles.row}>
            <button
              disabled={!ready}
              aria-label={'Star ' + r.name}
              aria-pressed={stars.includes(r.id)}
              onClick={() => toggle(r.id)}
            >
              {stars.includes(r.id) ? '★' : '☆'}
            </button>
            <div>
              <small>{r.kind}</small>
              <h2>
                <Link href={'/dashboard/agents/' + r.id}>{r.name}</Link>
              </h2>
              <span>{r.approval}</span>
            </div>
            <div>
              <strong>{r.status}</strong>
              {r.last ? (
                <p>
                  <Link href={r.last.href}>{r.last.status}</Link> ·{' '}
                  {r.last.event || r.last.start
                    ? (r.last.event || r.last.start)!.slice(0, 10)
                    : 'Time unavailable'}
                </p>
              ) : (
                <p>No recorded executions</p>
              )}
              {r.last?.result && <small className={styles.preview}>{r.last.result}</small>}
            </div>
          </article>
        ))}
        {!visible.length && <p>No matching agents.</p>}
      </div>
    </>
  )
}
