'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useHydrated } from '@/components/dashboard/useHydrated'
import { useRouter } from 'next/navigation'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import { ReplovaLoading } from '@/components/brand/ReplovaLoading'
import { turnProgress } from './turnProgress'
import { OperationalAnswer } from './OperationalAnswer'
import {
  assistantFocus,
  assistantRanges,
  conversationStarters,
  type AssistantRange,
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
  range: AssistantRange
  start: string
  end: string
  initial: { thread: Conversation; turns: AssistantTurn[] } | null
  feedbackId?: string
  unavailable: boolean
  showHistory: boolean
}
const running = (t?: AssistantTurn) =>
  t?.status === 'sending' || t?.status === 'retrieving' || t?.status === 'generating'

function ResponseActivity({ turn }: { turn: AssistantTurn }) {
  const steps = turnProgress(turn)
  return <details className={styles.answerProgress} data-disclosure>
    <summary>{turn.status === 'complete' ? `Response activity · ${steps.length} steps` : 'Response activity'}</summary>
    <ol className={styles.progress}>{steps.map(step => <li key={step}>{step}</li>)}</ol>
  </details>
}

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

  const [composerPanel, setComposerPanel] = useState<'sources' | 'settings' | null>(props.range === 'custom' ? 'settings' : null)
  const [copiedTurn, setCopiedTurn] = useState('')
  const [editing, setEditing] = useState(false)
  const sourcesButton = useRef<HTMLButtonElement>(null)
  const settingsButton = useRef<HTMLButtonElement>(null)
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
    setEditing(false)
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
    setEditing(false)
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
    setComposerPanel(null)
    setNotice('')
    follow.current = true
    let active = thread
    const id = retry?.id ?? crypto.randomUUID()
    try {
      if (!active) {
        const result = await startConversation(question, location, range, focus, start, end, feedbackId)
        if (request.signal.aborted) return
        if (!result.ok) {
          setNotice(result.message)
          setText(question)
          setComposerPanel('settings')
          return
        }
        active = result.thread
        setThread(active)
        address(active.id)
        window.dispatchEvent(new Event('replova:conversation-list'))
      }
      setText('')
      setEditing(false)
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
        setNotice('Could not start the conversation. Try again in a moment.')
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
  async function copyQuery(turn: AssistantTurn) {
    try {
      await navigator.clipboard.writeText(turn.question)
      setCopiedTurn(turn.id)
    } catch {
      setNotice('Could not copy the query.')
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
      {editing && <div className={styles.editNotice}>
        Revising a previous query <button type="button" onClick={() => { setEditing(false); setText('') }}>Cancel edit</button>
      </div>}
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
      <div className={styles.tools} onKeyDown={event => {
        if (event.key !== 'Escape' || !composerPanel) return
        const trigger = composerPanel === 'sources' ? sourcesButton : settingsButton
        trigger.current?.focus()
        setComposerPanel(null)
        event.stopPropagation()
      }}>
        {!thread ? <div className={styles.composerActions}>
          <button ref={sourcesButton} className={styles.contextButton} type="button" disabled={!hydrated} aria-controls="assistant-sources"
            aria-expanded={composerPanel === 'sources'} onClick={() => setComposerPanel(composerPanel === 'sources' ? null : 'sources')}>
            <span className="sr-only">Choose a source. Current source: </span>{assistantFocus[focus]}<span className={styles.chevron} aria-hidden="true" />
          </button>
          <button ref={settingsButton} className={styles.composerIcon} type="button" disabled={!hydrated} aria-controls="assistant-scope"
            aria-expanded={composerPanel === 'settings'} aria-label="Conversation settings" title="Conversation settings"
            onClick={() => setComposerPanel(composerPanel === 'settings' ? null : 'settings')}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5h12M4 10h12M4 15h12M7 3v4m6 1v4m-5 1v4" /></svg>
          </button>
        </div> : <span className={styles.savedScope} title="Saved conversation context">{assistantFocus[thread.focus]} ? {scopeLabel}</span>}
        <div className={styles.composerActions}>
          <ComposerDictation disabled={!hydrated || busy || approving} onTranscript={words => setText(previous => [previous.trim(), words].filter(Boolean).join(' ').slice(0, 1000))} />
          {busy ? (
            <button className={styles.send} type="button" aria-label="Stop answer" disabled={!thread || !last || last.status === 'sending'}
              onClick={() => void stop()}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="6" y="6" width="8" height="8" rx="1" /></svg>
            </button>
          ) : (
            <button className={styles.send} aria-label="Send question" disabled={!hydrated || !text.trim() || approving}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12m-5-5 5 5-5 5" /></svg>
            </button>
          )}
        </div>
        {!thread && <div className={styles.composerPanels}>
          <div id="assistant-sources" className={styles.composerPanel} data-open={composerPanel === 'sources'}
            inert={composerPanel !== 'sources'} aria-hidden={composerPanel !== 'sources'}>
            <div className={styles.panelClip}><div className={styles.sourceChoices} aria-label="Workspace sources">
              {Object.entries(assistantFocus).map(([id, label]) => (
                <button type="button" key={id} aria-pressed={id === focus} onClick={() => {
                  setFocus(id as Focus)
                  setComposerPanel(null)
                  sourcesButton.current?.focus()
                }}>{label}</button>
              ))}
            </div></div>
          </div>
          <div id="assistant-scope" className={styles.composerPanel} data-open={composerPanel === 'settings'}
            inert={composerPanel !== 'settings'} aria-hidden={composerPanel !== 'settings'}>
            <div className={styles.panelClip}>
              <div className={styles.scope}>
                <label>Location<select aria-label="Location" value={location} onChange={event => setLocation(event.target.value)}>
                  <option value="all">All locations</option>
                  {props.sites.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
                </select></label>
                <label>Date range<select aria-label="Date range" value={range} onChange={event => setRange(event.target.value as AssistantRange)}>
                  {Object.entries(assistantRanges).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select></label>
              </div>
              {range === 'custom' && <div className={styles.dates}>
                <label>From <input type="date" value={start} max={end} onChange={event => setStart(event.target.value)} /></label>
                <label>Through <input type="date" value={end} min={start} onChange={event => setEnd(event.target.value)} /></label>
              </div>}
            </div>
          </div>
        </div>}
      </div>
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
                    <div className={styles.query}>
                      <p className={styles.question}>{t.question}</p>
                      <div className={styles.queryActions}>
                        <button type="button" onClick={() => void copyQuery(t)}>{copiedTurn === t.id ? 'Copied' : 'Copy'}</button>
                        <button type="button" disabled={busy || approving} onClick={() => {
                          setText(t.question)
                          setEditing(true)
                          input.current?.focus()
                        }}>Edit query</button>
                        <span className="sr-only" role="status">{copiedTurn === t.id ? 'Query copied' : ''}</span>
                      </div>
                    </div>
                    <div className={styles.author}>
                      <ReplovaLogo variant="icon" height={16} decorative /> Replova AI
                    </div>
                    {t.answer && <ResponseActivity turn={t} />}
                    {t.answer && <OperationalAnswer answer={t.answer} streaming={running(t)} sources={t.evidence.sources} findings={t.evidence.findings} />}
                    {running(t) && (
                      <ReplovaLoading label={
                        t.status === 'sending'
                          ? 'Sending question…'
                          : t.status === 'retrieving'
                            ? 'Retrieving workspace evidence…'
                            : 'Preparing answer…'}
                      />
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
