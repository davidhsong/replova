'use client'

import { useEffect, useRef, useState } from 'react'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import type { DemoProduct } from '@/lib/homeDemo'
import styles from './FeedbackDashboard.module.css'

const questions = ['Which themes repeat?', 'What’s working well?', 'What should I improve first?']
type Turn = { id: string; question: string; answer?: string; error?: string }
const emptyThreads: Record<DemoProduct, Turn[]> = { Dot: [], Tap: [], AI: [] }

export function DemoChat({ product, workspace, onClose }: { product: DemoProduct; workspace?: {id:string; location:string | null}; onClose?: ()=>void }) {
  const [threads, setThreads] = useState(emptyThreads)
  const [drafts, setDrafts] = useState({ Dot: '', Tap: '', AI: '' })
  const requests = useRef(new Map<DemoProduct, AbortController>())
  const log = useRef<HTMLDivElement>(null)
  const turns = threads[product]
  const last = turns.at(-1)
  const pending = Boolean(last && !last.answer && !last.error)

  useEffect(() => {
    const controllers = requests.current
    return () => { controllers.forEach(c => c.abort()); controllers.clear() }
  }, [])
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [turns])

  async function send(text: string, retry = false) {
    const question = text.trim()
    if (!question || requests.current.has(product)) return
    const controller = new AbortController()
    requests.current.set(product, controller)
    const id = (retry && last?.id) || crypto.randomUUID()
    const previous = retry ? turns.slice(0, -1) : turns
    function update(turn: Turn) {
      setThreads(current => ({ ...current, [product]: [...previous, turn] }))
    }
    update({ id, question })
    if (!retry && text === drafts[product]) setDrafts(current => ({ ...current, [product]: '' }))
    try {
      const response = await fetch(workspace ? '/api/dashboard/chat' : '/api/demo/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ turnId: id, product, workspace, question, history: previous.filter(turn => turn.answer).slice(-4)
          .map(turn => workspace ? turn.id : { question: turn.question, answer: turn.answer!.slice(0, 1600) }) }),
      })
      const result = await response.json()
      if (!response.ok || !result.answer) throw new Error(result.error || 'Chat is temporarily unavailable.')
      update({ id, question, answer: result.answer })
    } catch (error) {
      if (!controller.signal.aborted) update({ id, question, error: error instanceof Error ? error.message : 'Unable to reach Replova.' })
    } finally {
      requests.current.delete(product)
    }
  }

  return <aside className={`${workspace ? styles.workspaceChat : 'demo-detail'} ${styles.chat}`} aria-label={workspace ? 'Ask Replova' : `Replova ${product} demo chat`}>
    <div className={styles.chatHeading}><ReplovaLogo variant="icon" height={24} decorative /><strong>{workspace ? 'Ask Replova' : 'Replova AI'}</strong>{onClose && <button type="button" aria-label="Close Ask Replova" onClick={onClose}>×</button>}</div>
    <div className={styles.suggestions}>
      {questions.map(question => <button key={question} type="button" disabled={pending} onClick={() => send(question)}>
        <ReplovaLogo variant="icon" height={16} decorative />{question}
      </button>)}
    </div>
    <div ref={log} className={styles.thread} role="log" aria-label="Conversation" aria-live="polite" tabIndex={0}>
      {turns.map((turn, index) => <div key={index} className={styles.turn}>
        <p><b>You</b>{turn.question}</p>
        <p><b>Replova AI</b>{turn.answer || turn.error || (workspace ? 'Reading location feedback…' : 'Reading the demo feedback…')}</p>
        {turn.error && index === turns.length - 1 && <button type="button" onClick={() => send(turn.question, true)}>Retry</button>}
      </div>)}
    </div>
    <form className={styles.composer} onSubmit={event => { event.preventDefault(); void send(drafts[product]) }}>
      <input value={drafts[product]} onChange={event => setDrafts({ ...drafts, [product]: event.target.value })}
        maxLength={500} aria-label="Your question" placeholder="Ask about this feedback…" />
      <button disabled={pending || !drafts[product].trim()} type="submit" aria-label="Send question">↑</button>
    </form>
  </aside>
}
