'use client'

import { useEffect, useRef, useState } from 'react'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import type { DemoProduct } from '@/lib/homeDemo'
import styles from './DemoChat.module.css'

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
    if (!retry) setDrafts(current => ({ ...current, [product]: '' }))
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
      const message = controller.signal.aborted ? 'Answer stopped.' : error instanceof Error ? error.message : 'Unable to reach Replova.'
      update({ id, question, error: message })
    } finally {
      if (requests.current.get(product) === controller) requests.current.delete(product)
    }
  }

  return <aside className={styles.chat} aria-label={workspace ? 'Ask Replova' : `Replova ${product} demo chat`}>
    <header className={styles.header}><span>{turns.length ? 'Conversation' : 'New chat'}</span>
      <button type="button" onClick={onClose} aria-label="Close Ask Replova">×</button>
    </header>
    <div ref={log} className={styles.thread} role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions text">
      {!turns.length && <div className={styles.welcome}>
        <h3>How can I help?</h3>
        <div className={styles.presets}>{questions.map(question => <button type="button" key={question} onClick={() => send(question)}>
          <span className={styles.tile}><ReplovaLogo variant="icon" surface="dark" height={12} decorative /></span>
          {question}<span aria-hidden="true" className={styles.arrow}>→</span>
        </button>)}</div>
      </div>}
      {turns.map(turn => <div className={styles.turn} key={turn.id}>
        <p className={styles.question}>{turn.question}</p>
        {turn.answer ? <ul className={styles.answer}>{turn.answer.split(/\r?\n/).filter(point=>point.trim()).map((point,index)=>
          <li key={index}>{point}</li>)}</ul> : turn.error
          ? <div className={styles.error}>{turn.error} {turn === last && <button type="button" onClick={() => send(turn.question, true)}>Retry</button>}</div>
          : <div className={styles.pending}><span className={styles.dots} aria-hidden="true">
            {Array.from({length:9}, (_, i) => <i key={i} style={{animationDelay: 90 * (i % 3 + Math.abs(Math.floor(i / 3) - 1)) + 'ms'}} />)}
          </span>Thinking...</div>}
      </div>)}
    </div>
    <form className={styles.composer} onSubmit={event => { event.preventDefault(); void send(drafts[product]) }}>
      <textarea value={drafts[product]} onChange={event => setDrafts({ ...drafts, [product]: event.target.value })}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }
        }} maxLength={500} aria-label="Your question" placeholder="Ask a question…" />
      {pending && <button className={styles.stop} type="button" aria-label="Stop answer" onClick={() => requests.current.get(product)?.abort()}>Stop</button>}
      <button disabled={pending || !drafts[product].trim()} type="submit" aria-label="Send question">↑</button>
    </form>
  </aside>
}
