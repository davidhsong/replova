'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useHydrated } from '@/components/dashboard/useHydrated'
import { useRouter } from 'next/navigation'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import { OperationalAnswer } from './OperationalAnswer'
import {
  assistantFocus,
  conversationStarters,
  type Conversation,
  type AssistantTurn,
  type Focus,
} from '@/lib/assistantTypes'
import { approveConversationPlan, openConversation, startConversation, stopConversationTurn } from './actions'
import { HistoryDialog } from './HistoryDialog'
import { ComposerDictation } from './ComposerDictation'
import { ExecutionPanel } from './ExecutionPanel'
import styles from './Workspace.module.css'

type Props = {
  sites: { id: string; name: string }[]
  location: string
  range: string
  start: string
  end: string
  initial: { thread: Conversation; turns: AssistantTurn[] } | null
  feedbackId?: string
  unavailable: boolean
  showHistory: boolean
}
const running = (t?: AssistantTurn) =>
  t?.status === 'sending' || t?.status === 'retrieving' || t?.status === 'generating'
export function ConversationWorkspace(props: Props) {
  const hydrated = useHydrated()
  const router = useRouter()
  function address(id?: string) {
    const url = new URL(window.location.href)
    url.searchParams.delete('feedback')
    url.searchParams.delete('history')
    if (id) url.searchParams.set('conversation', id)
    else url.searchParams.delete('conversation')
    router.replace(url.pathname + url.search, { scroll: false })
  }

  const [showScope, setShowScope] = useState(props.range === 'custom')
  const [thread, setThread] = useState(props.initial?.thread ?? null)
  const [turns, setTurns] = useState<AssistantTurn[]>(props.initial?.turns ?? [])
  const [feedbackId, setFeedbackId] = useState(props.feedbackId)
  const [text, setText] = useState(
    props.feedbackId
      ? 'Investigate this submission and compare it with other feedback at this location.'
      : '',
  )
  const [location, setLocation] = useState(props.location)
  const [range, setRange] = useState(props.range)
  const [start, setStart] = useState(props.start)
  const [end, setEnd] = useState(props.end)
  const [focus, setFocus] = useState<Focus>('auto')
  const [history, setHistory] = useState(props.showHistory)
  const [panel, setPanel] = useState('')
  const [notice, setNotice] = useState(props.unavailable ? 'That conversation is unavailable.' : '')
  const [working, setWorking] = useState(false)
  const [approving, setApproving] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const feed = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const last = turns.at(-1)
  const busy = working || running(last)
  const selected = turns.find((t) => t.id === panel)
  const scopeLabel = thread
    ? (props.sites.find((s) => s.id === thread.location_id)?.name ?? 'All locations') +
      ' · ' +
      thread.start_day +
      ' – ' +
      thread.end_day
    : ''
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => {
    if (follow.current && feed.current) feed.current.scrollTop = feed.current.scrollHeight
  }, [turns])
  useEffect(() => {
    if (working || !thread || !running(last)) return
    let active = true
    const timer = setInterval(() => {
      openConversation(thread.id)
        .then((r) => {
          if (active) setTurns(r.turns)
        })
        .catch(() => {
          if (active) setNotice('Could not refresh this conversation.')
        })
    }, 2200)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [working, thread, last])
  function fresh() {
    setFeedbackId(undefined)
    setThread(null)
    setTurns([])
    setText('')
    setPanel('')
    setNotice('')
    address()
    input.current?.focus()
  }
  async function reopen(id: string) {
    const r = await openConversation(id)
    setFeedbackId(undefined)
    setThread(r.thread)
    setTurns(r.turns)
    setPanel('')
    setText('')
    setNotice('')
    address(id)
    follow.current = true
  }
  const runSidebarAction = useEffectEvent((event: Event) => {
    if (busy || approving) {
      setNotice('Finish or stop the current answer before switching conversations.')
      return
    }
    if (event.type === 'replova:conversation-history') {
      setHistory(true)
      return
    }
    if (event.type === 'replova:new-conversation') fresh()
    else {
      const id = (event as CustomEvent<string>).detail
      void reopen(id).catch(() => setNotice('That conversation is unavailable.'))
    }
  })
  useEffect(() => {
    const events = ['replova:new-conversation', 'replova:open-conversation', 'replova:conversation-history']
    const listener = (event: Event) => runSidebarAction(event)
    for (const event of events) window.addEventListener(event, listener)
    return () => {
      for (const event of events) window.removeEventListener(event, listener)
    }
  }, [])
  function patch(id: string, fields: Partial<AssistantTurn>) {
    setTurns((list) => list.map((t) => (t.id === id ? { ...t, ...fields } : t)))
  }
  async function send(question: string, retry?: AssistantTurn) {
    question = question.trim()
    if (!question || controller.current || busy || approving) return
    const request = new AbortController()
    controller.current = request
    setWorking(true)
    setNotice('')
    follow.current = true
    let active = thread
    const id = retry?.id ?? crypto.randomUUID()
    try {
      if (!active) {
        active = await startConversation(question, location, range, focus, start, end, feedbackId)
        if (request.signal.aborted) return
        setThread(active)
        address(active.id)
        window.dispatchEvent(new Event('replova:conversation-list'))
      }
      setText('')
      const pending: AssistantTurn = {
        id,
        question,
        status: 'sending',
        evidence: retry?.evidence ?? {},
        answer: '',
        message: null,
        follow_ups: [],
        created_at: new Date().toISOString(),
      }
      if (retry) patch(id, pending)
      else setTurns((list) => [...list, pending])
      const response = await fetch('/api/dashboard/assistant', {
        method: 'POST',
        signal: request.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, threadId: active.id, question }),
      })
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.error ?? 'Could not load the answer.')
      }
      if (response.headers.get('content-type')?.includes('application/json')) {
        patch(id, (await response.json()).turn)
        return
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = '',
        complete = false
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += value
          const lines = buffer.split('\n')
          buffer = lines.pop()!
          for (const line of lines) {
            if (!line) continue
            const event = JSON.parse(line)
            if (event.error) throw new Error(event.error)
            if (event.turn) {
              patch(id, event.turn)
              complete = true
            } else if (typeof event.text === 'string') patch(id, { answer: event.text })
            else if (event.status)
              patch(id, { status: event.status, ...(event.evidence ? { evidence: event.evidence } : {}) })
          }
        }
        if (!complete) throw new Error('The connection was interrupted.')
      } finally {
        await reader.cancel().catch(() => {})
      }
    } catch (error) {
      const message = request.signal.aborted
        ? 'Generation stopped.'
        : error instanceof Error
          ? error.message
          : 'Could not finish the request.'
      if (active) patch(id, { status: request.signal.aborted ? 'stopped' : 'failed', message })
      else {
        setNotice('Could not start the conversation. Check the context and try again.')
        setText(question)
      }
    } finally {
      controller.current = null
      setWorking(false)
    }
  }
  async function stop() {
    controller.current?.abort()
    if (!thread || !last) return
    try {
      await stopConversationTurn(thread.id, last.id)
      await reopenAfterStop(thread.id)
    } catch {
      setNotice('Reopen this conversation to check its saved status.')
    }
  }
  async function reopenAfterStop(id: string) {
    const saved = await openConversation(id)
    setTurns(saved.turns)
  }
  async function approve() {
    if (!selected || !thread || approving) return
    setApproving(true)
    setNotice('')
    try {
      const result = await approveConversationPlan(thread.id, selected.id)
      patch(selected.id, { evidence: { ...selected.evidence, result } })
    } catch {
      setNotice('Could not save the plan. Reopen this conversation and check the supporting evidence.')
    } finally {
      setApproving(false)
    }
  }
  const composer = (
    <form
      className={styles.composer}
      onSubmit={(e) => {
        e.preventDefault()
        void send(text)
      }}
    >
      <textarea
        ref={input}
        aria-label="Your question"
        disabled={!hydrated}
        value={text}
        maxLength={1000}
        rows={thread ? 2 : 3}
        placeholder={thread ? 'Ask a follow-up…' : 'Ask about your business…'}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            e.currentTarget.form?.requestSubmit()
          }
        }}
      />
      {(thread?.feedback_id || feedbackId) && (
        <a
          href={
            '/dashboard/feedback?location=' +
            encodeURIComponent(thread?.location_id ?? location) +
            '&entry=' +
            encodeURIComponent(thread?.feedback_id || feedbackId!)
          }
        >
          View linked feedback
        </a>
      )}
      {thread?.issue_pattern && <a href={'/dashboard/themes?'+new URLSearchParams({location:thread.location_id!,pattern:thread.issue_pattern,start:thread.start_day,end:thread.end_day})}>View recurring issue</a>}
      <div className={styles.tools}>
        {!thread && (
          <div className={styles.composerActions}>
            <details className={styles.sourceMenu} onKeyDown={event => {
              if (event.key !== 'Escape' || !event.currentTarget.open) return
              event.currentTarget.open = false
              event.currentTarget.querySelector('summary')?.focus()
              event.stopPropagation()
            }}>
              <summary className={styles.composerIcon} aria-label="Choose a source" title="Choose a source">
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
              </summary>
              <div aria-label="Workspace sources">
                {Object.entries(assistantFocus).map(([id, label]) => (
                  <button type="button" key={id} aria-pressed={id === focus} onClick={event => {
                    setFocus(id as Focus)
                    const menu = event.currentTarget.closest('details')
                    if (menu) menu.open = false
                    menu?.querySelector('summary')?.focus()
                  }}>{label}</button>
                ))}
              </div>
            </details>
            <button className={styles.composerIcon} type="button" aria-controls="assistant-scope" aria-expanded={showScope}
              aria-label="Conversation settings" title="Conversation settings" onClick={() => setShowScope(!showScope)}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5h12M4 10h12M4 15h12" /><path d="M7 3v4m6 1v4m-5 1v4" /></svg>
            </button>
            <span className={styles.activeFocus}>{assistantFocus[focus]}</span>
          </div>
        )}
        <div id="assistant-scope" className={styles.scope} data-selecting={!thread} data-expanded={showScope}>
          {thread ? (
            <span title="Saved conversation context">
              {assistantFocus[thread.focus]} · {scopeLabel}
            </span>
          ) : (
            <>
              <select
                aria-label="Business context"
                value={focus}
                onChange={(e) => setFocus(e.target.value as Focus)}
              >
                {Object.entries(assistantFocus).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
              <select aria-label="Location" value={location} onChange={(e) => setLocation(e.target.value)}>
                <option value="all">All locations</option>
                {props.sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select aria-label="Date range" value={range} onChange={(e) => setRange(e.target.value)}>
                {['7', '30', '90'].map((r) => (
                  <option key={r} value={r}>
                    Last {r} days
                  </option>
                ))}
                <option value="custom">Custom dates</option>
              </select>
            </>
          )}
        </div>
        <div className={styles.composerActions}>
          <ComposerDictation disabled={!hydrated || busy || approving} onTranscript={words => setText(previous => [previous.trim(), words].filter(Boolean).join(' ').slice(0, 1000))} />
          {busy ? (
            <button
              className={styles.send}
              type="button"
              aria-label="Stop answer"
              disabled={!thread || !last || last.status === 'sending'}
              onClick={() => void stop()}
            >
              ■
            </button>
          ) : (
            <button
              className={styles.send}
              aria-label="Send question"
              disabled={busy || !text.trim() || approving}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12m-5-5 5 5-5 5" /></svg>
            </button>
          )}
        </div>
      </div>
      {!thread && showScope && range === 'custom' && (
        <div className={styles.dates}>
          <label>
            From <input type="date" value={start} max={end} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label>
            Through <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
      )}
    </form>
  )
  return (
    <div className={styles.workspace} data-panel={Boolean(selected)}>
      <div className={styles.column}>
        <nav className={styles.toolbar} aria-label="Conversation controls">
          <button onClick={() => setHistory(true)} disabled={!hydrated || busy || approving}>
            <span aria-hidden="true">◷</span> History
          </button>
          <button onClick={fresh} disabled={busy || approving || !thread}>
            <span aria-hidden="true">＋</span> New conversation
          </button>
          {last && (
            <button aria-expanded={Boolean(selected)} onClick={() => setPanel(selected ? '' : last.id)}>
              Details
            </button>
          )}
        </nav>
        {notice && (
          <p className={styles.notice} role="alert">
            {notice}
          </p>
        )}
        {!thread ? (
          <div className={styles.empty}>
            <div className={styles.intro}>
                <h1>What would you like <em>to improve?</em></h1>
            </div>
            {composer}
            <div className={styles.suggestions}>
              {conversationStarters.map((question) => (
                <button key={question} disabled={!hydrated || busy} onClick={() => void send(question)}>
                  {question}
                  <span aria-hidden="true">↗</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div
              className={styles.transcript}
              ref={feed}
              onScroll={(e) => {
                const el = e.currentTarget
                follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 80
              }}
            >
              <div className={styles.reading}>
                <h1>{thread.title}</h1>
                {turns.map((t) => (
                  <article key={t.id} id={"turn-"+t.id} className={styles.turn}>
                    {(t.id !== turns[0]?.id || thread.title !== t.question) && (
                      <p className={styles.question}>{t.question}</p>
                    )}
                    <div className={styles.author}>
                      <ReplovaLogo variant="icon" height={16} decorative /> Replova AI
                    </div>
                    {t.answer && <OperationalAnswer answer={t.answer} streaming={running(t)} sources={t.evidence.sources} findings={t.evidence.findings} />}
                    {running(t) && (
                      <small role="status">
                        {t.status === 'sending'
                          ? 'Sending question…'
                          : t.status === 'retrieving'
                            ? 'Retrieving workspace evidence…'
                            : 'Preparing answer…'}
                      </small>
                    )}
                    {t.message && (
                      <p role="status">
                        {t.message}{' '}
                        {t.id === last?.id && (
                          <button disabled={busy} onClick={() => void send(t.question, t)}>
                            Retry
                          </button>
                        )}
                      </p>
                    )}
                    {t.evidence.sources?.length ? (
                      <button
                        className={styles.sourceLink}
                        aria-expanded={panel === t.id}
                        onClick={() => setPanel(panel === t.id ? '' : t.id)}
                      >
                        {t.evidence.proposal ? 'Review action proposal' : 'View evidence'} ·{' '}
                        {t.evidence.sources.length} sources ↗
                      </button>
                    ) : null}
                    {t.id === last?.id && !busy && t.follow_ups.length > 0 && (
                      <div className={styles.followups}>
                        {t.follow_ups.map((q) => (
                          <button key={q} onClick={() => void send(q)}>
                            {q} ↗
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </div>
            <div className={styles.footer}>{composer}</div>
          </>
        )}
      </div>
      {selected && (
        <ExecutionPanel
          actionContext={thread && (thread.location_id || selected.evidence.proposal?.location) ? {thread:thread.id,location:selected.evidence.proposal?.location || thread.location_id!} : undefined}
          turn={selected}
          scopeLabel={scopeLabel}
          focusLabel={assistantFocus[thread?.focus ?? focus]}
          onClose={() => setPanel('')}
          approving={approving}
          onApprove={() => void approve()}
        />
      )}
      {history && (
        <HistoryDialog
          onClose={() => setHistory(false)}
          onOpen={reopen}
          onEdit={(id, change) => {
            window.dispatchEvent(new Event('replova:conversation-list'))
            if (id === thread?.id) {
              if (change) setThread({ ...thread, ...change })
              else fresh()
            }
          }}
        />
      )}
    </div>
  )
}
