'use client'
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { beginIssueInvestigation } from '@/app/dashboard/themes/actions'
import type { Query } from '@/lib/pilot/feedback'
import { useHydrated } from '@/components/dashboard/useHydrated'
import styles from './WorkspaceViews.module.css'

export function InvestigateIssue({ query }: { query: Query }) {
  const router = useRouter(),
    hydrated = useHydrated()
  const lock = useRef(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  async function run() {
    if (lock.current) return
    lock.current = true
    let thread = ''
    try {
      setError('')
      setStatus('Opening investigation…')
      const run = await beginIssueInvestigation(query)
      thread = run.id
      const response = await fetch('/api/dashboard/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threadId: thread, id: crypto.randomUUID(), question: run.question }),
      })
      if (!response.ok || !response.body) throw new Error('Investigation could not start.')
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        const lines = (buffer + value).split('\n')
        buffer = lines.pop()!
        for (const line of lines.filter(Boolean)) {
          const event = JSON.parse(line)
          if (event.status === 'retrieving') setStatus('Retrieving evidence…')
          if (event.status === 'generating') setStatus('Preparing findings…')
        }
      }
    } catch {
      setError('Could not complete the investigation. Check the saved run or try again.')
    } finally {
      if (thread) router.push('/dashboard/assistant?conversation=' + thread)
      else {
        lock.current = false
        setStatus('')
      }
    }
  }
  return (
    <div>
      <button
        type="button"
        disabled={!hydrated || Boolean(status)}
        className={styles.button + ' ' + styles.primary}
        onClick={run}
      >
        {status || 'Investigate with Replova AI'}
      </button>
      <span role="status">{error || (status && <span className={styles.srOnly}>{status}</span>)}</span>
    </div>
  )
}
