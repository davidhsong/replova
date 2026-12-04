'use client'

import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import type { DemoProduct } from '@/lib/homeDemo'
import styles from './DemoChat.module.css'
import { ReplovaLoading } from '@/components/brand/ReplovaLoading'
import { chatFollowUps } from '@/lib/chatAnswer'
import { defaultChatSuggestions } from '@/lib/chatInterests'
import { ChatAnswer } from './ChatAnswer'
import { publicDemoDetail, publicDemoReply } from '@/lib/publicDemoChat'
import { WorkspaceNavigation } from '@/components/dashboard/shell/DashboardNavigation'
import Link from 'next/link'

const defaultSuggestions={suggestions:defaultChatSuggestions,personalized:false}
type Turn = { id: string; question: string; answer?: string; followUps?: string[]; streaming?: boolean; error?: string }
const emptyThreads: Record<DemoProduct, Turn[]> = { Dot: [], Tap: [], AI: [] }

function suggestionState(data:{suggestions?:unknown;personalized?:unknown}) {
  const suggestions=chatFollowUps(data.suggestions)
  return suggestions.length===3 ? {suggestions,personalized:data.personalized===true} : null
}

export type ChatWorkspace = { id: string; location: string | null; filters?: { location?: string; range?: string; start?: string; end?: string; employee?:string } }

export function DemoChat({ product, workspace, onClose, publicPreview }: {
  product: DemoProduct; workspace?: ChatWorkspace; onClose?: ()=>void; publicPreview?: boolean;
}) {
  const [threads, setThreads] = useState(emptyThreads)
  const {navigate}=useContext(WorkspaceNavigation)
  const [drafts, setDrafts] = useState({ Dot: '', Tap: '', AI: '' })
  const requests = useRef(new Map<DemoProduct, AbortController>())
  const log = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const followLatest = useRef(true)
  const lastScrollTop = useRef(0)
  const [showJump,setShowJump]=useState(false)
  const [starters,setStarters]=useState(defaultSuggestions)
  const [resetState,setResetState]=useState<'idle'|'resetting'|'error'>('idle')
  const suggestionVersion=useRef(0)
  const suggestionsUrl=workspace && !publicPreview ? '/api/dashboard/chat?workspace='+encodeURIComponent(workspace.id) : null
  const turns = threads[product]
  const last = turns.at(-1)
  const pending = Boolean(last && (!last.answer || last.streaming) && !last.error)

  useEffect(() => {
    const controllers = requests.current
    return () => { controllers.forEach(c => c.abort()); controllers.clear() }
  }, [])
  useEffect(()=>{
    if (!suggestionsUrl) return
    const controller=new AbortController()
    const version=suggestionVersion.current
    void fetch(suggestionsUrl,{signal:controller.signal,cache:'no-store'}).then(async response=>{
      if (!response.ok) return
      const state=suggestionState(await response.json())
      if (!controller.signal.aborted && state && version===suggestionVersion.current) setStarters(state)
    }).catch(()=>{})
    return ()=>controller.abort()
  },[suggestionsUrl])

  function acceptSuggestions(data:{suggestions?:unknown;personalized?:unknown}) {
    const state=suggestionState(data)
    if (!suggestionsUrl || !state) return
    suggestionVersion.current++
    setStarters(state)
  }

  async function resetSuggestions() {
    if (!suggestionsUrl || resetState==='resetting') return
    setResetState('resetting')
    try {
      const response=await fetch(suggestionsUrl,{method:'DELETE'})
      if (!response.ok) throw new Error('Unable to reset')
      acceptSuggestions(await response.json())
      setResetState('idle')
    } catch { setResetState('error') }
  }
  function pinToBottom() {
    if (!followLatest.current || !log.current) return
    log.current.scrollTop = log.current.scrollHeight
    lastScrollTop.current = log.current.scrollTop
  }

  useLayoutEffect(() => {
    pinToBottom()
  }, [turns])
  useEffect(() => {
    if (!log.current || !content.current) return
    const observer = new ResizeObserver(pinToBottom)
    observer.observe(log.current)
    observer.observe(content.current)
    return () => observer.disconnect()
  }, [])

  function resumeLatest() {
    followLatest.current=true
    setShowJump(false)
    pinToBottom()
  }

  async function send(text: string, retry = false) {
    const question = text.trim()
    if (!question || requests.current.has(product)) return
    resumeLatest()
    if (publicPreview) {
      const controller=new AbortController()
      requests.current.set(product,controller)
      const turn = { id:crypto.randomUUID(), question }
      setThreads(current=>({ ...current, [product]:[...current[product],turn] }))
      setDrafts(current=>({ ...current, [product]:'' }))
      const timer=setTimeout(()=>{
        if (controller.signal.aborted) return
        requests.current.delete(product)
        setThreads(current=>({...current,[product]:current[product].map(item=>item.id===turn.id?{...item,answer:publicDemoDetail}:item)}))
      },720)
      controller.signal.addEventListener('abort',()=>{
        clearTimeout(timer)
        requests.current.delete(product)
        setThreads(current=>({...current,[product]:current[product].map(item=>item.id===turn.id?{...item,error:'Answer stopped.'}:item)}))
      },{once:true})
      return
    }
    const controller = new AbortController()
    requests.current.set(product, controller)
    const id = (retry && last?.id) || crypto.randomUUID()
    const previous = retry ? turns.slice(0, -1) : turns
    function update(turn: Turn) {
      if (requests.current.get(product) !== controller) return
      setThreads(current => ({ ...current, [product]: [...previous, turn] }))
    }
    let partial: string | undefined
    function openDestination(value: unknown) {
      if (workspace && typeof value==='string' &&
        /^\/dashboard\/(?:feedback|team)\?(?:employee|member)=[0-9a-f-]{36}(?:&location=all&range=all)?$/i.test(value)) navigate(value)
    }
    update({ id, question })
    if (!retry) setDrafts(current => ({ ...current, [product]: '' }))
    try {
      const response = await fetch(workspace ? '/api/dashboard/chat' : '/api/demo/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: workspace ? 'application/x-ndjson' : 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ turnId: id, product, workspace, question, history: previous.filter(turn => turn.answer && !turn.error).slice(-4)
          .map(turn => workspace ? turn.id : { question: turn.question, answer: turn.answer!.slice(0, 1600) }) }),
      })
      if (response.ok && response.body && response.headers.get('content-type')?.startsWith('application/x-ndjson')) {
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
        let buffer = '', completed = false
        try {
          for (;;) {
            const { value, done } = await reader.read()
            if (done) break
            buffer += value
            const lines = buffer.split('\n')
            buffer = lines.pop()!
            for (const line of lines) {
              if (!line) continue
              const frame = JSON.parse(line)
              if (frame.error) throw new Error(frame.error)
              if (frame.done && frame.answer) {
                completed = true
                acceptSuggestions(frame)
                update({ id, question, answer: frame.answer, followUps: chatFollowUps(frame.followUps, question) })
                openDestination(frame.destination)
              } else if (!completed && typeof frame.text === 'string' &&
                frame.text.split('\n').some((line: string) => /[\p{L}\p{N}]/u.test(line) &&
                  !/^\s*\*\*[^*]*(?:\*)?$/.test(line))) {
                partial = frame.text
                update({ id, question, answer: partial, streaming: true })
              }
            }
          }
          if (!completed) throw new Error('The answer was interrupted. Retry this turn.')
        } finally { await reader.cancel().catch(() => {}) }
      } else {
        const result = await response.json()
        if (!response.ok || !result.answer) throw new Error(result.error || 'Chat is temporarily unavailable.')
        acceptSuggestions(result)
        update({ id, question, answer: result.answer, followUps: chatFollowUps(result.followUps, question) })
        openDestination(result.destination)
      }
    } catch (error) {
      const message = controller.signal.aborted ? 'Answer stopped.' : error instanceof Error ? error.message : 'Unable to reach Replova.'
      update({ id, question, answer: controller.signal.aborted ? partial : undefined, error: message })
    } finally {
      if (requests.current.get(product) === controller) requests.current.delete(product)
    }
  }

  function newChat() {
    const active = requests.current.get(product)
    requests.current.delete(product)
    active?.abort()
    resumeLatest()
    setThreads(current => ({ ...current, [product]: [] }))
    setDrafts(current => ({ ...current, [product]: '' }))
  }

  return <aside className={styles.chat} data-workspace-chat={Boolean(workspace || publicPreview) || undefined} aria-label={workspace || publicPreview ? 'Ask Replova' : `Replova ${product} demo chat`}>
    <header className={styles.header}>
      {workspace || publicPreview ? <button type="button" className={styles.newChat} onClick={newChat}>New chat</button>
        : <span>{turns.length ? 'Conversation' : 'New chat'}</span>}
      {workspace && onClose && !publicPreview && <Link className={styles.workspaceLink}
        href={'/dashboard/assistant?'+new URLSearchParams(Object.entries(workspace.filters??{}).filter((pair):pair is [string,string]=>typeof pair[1]==='string'))}
        onClick={onClose}>Open workspace ↗</Link>}
      {onClose && <button type="button" onClick={onClose} aria-label="Close Ask Replova">×</button>}
    </header>
    <div ref={log} className={styles.thread} role="log" tabIndex={0} aria-label="Conversation" aria-live="polite" aria-relevant="additions text"
      onScroll={event=>{
        const element=event.currentTarget
        const bottom=element.scrollHeight-element.clientHeight-element.scrollTop<=8
        const shouldFollow=bottom || (followLatest.current && element.scrollTop>=lastScrollTop.current-1)
        lastScrollTop.current=element.scrollTop
        if (followLatest.current!==shouldFollow) {
          followLatest.current=shouldFollow
          setShowJump(!shouldFollow)
        }
      }}>
      <div ref={content}>
      {!turns.length && <div className={styles.welcome}>
        <h3>What would you like to improve?</h3>
        <div className={styles.presets}>{(suggestionsUrl?starters.suggestions:defaultChatSuggestions).map(question => <button type="button" key={question} onClick={() => send(question)}>
          <span className={styles.tile}><ReplovaLogo variant="icon" surface="dark" height={12} decorative /></span>
          {question}<span aria-hidden="true" className={styles.arrow}>→</span>
        </button>)}</div>
        {suggestionsUrl && starters.personalized && <div className={styles.starterPreferences}>
          <span>Based on recent questions</span>
          <button type="button" onClick={()=>void resetSuggestions()} disabled={resetState==='resetting'}>
            {resetState==='resetting'?'Resetting…':'Reset suggestions'}
          </button>
          {resetState==='error' && <span role="alert">Could not reset suggestions.</span>}
        </div>}
      </div>}
      {turns.map(turn => <div className={styles.turn} key={turn.id}>
        <p className={styles.question}>{turn.question}</p>
        {turn.answer && (publicPreview ? <><p>{turn.answer}</p><p><Link href="/demo" target="_top">{publicDemoReply}</Link></p></>
          : <ChatAnswer answer={turn.answer} streaming={turn.streaming} legacy={!workspace} />)}
        {turn.error
          ? <div className={styles.error}>{turn.error} {turn === last && <button type="button" onClick={() => send(turn.question, true)}>Retry</button>}</div>
          : !turn.answer && <ReplovaLoading delay={200} />}
        {!!turn.followUps?.length && <ul className={styles.followUps} aria-label="Suggested follow-up questions">
          {turn.followUps.map(suggestion => <li key={suggestion}>
            <button type="button" disabled={pending} onClick={() => send(suggestion)}>
              <span>{suggestion}</span><span aria-hidden="true">{'\u2197'}</span>
            </button>
          </li>)}
        </ul>}
      </div>)}
      </div>
    </div>
    {showJump && <button type="button" className={styles.jumpLatest} onClick={resumeLatest}>Jump to latest ↓</button>}
    <form className={styles.composer} onSubmit={event => { event.preventDefault(); void send(drafts[product]) }}>
      <textarea value={drafts[product]} onChange={event => setDrafts({ ...drafts, [product]: event.target.value })}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }
        }} maxLength={500} aria-label="Your question" placeholder="Ask a question…" />
      {pending && <button className={styles.stop} type="button" aria-label="Stop answer" onClick={() => requests.current.get(product)?.abort()}>
        {workspace || publicPreview ? <span className={styles.stopSquare} aria-hidden="true" /> : 'Stop'}
      </button>}
      <button disabled={pending || !drafts[product].trim()} type="submit" aria-label="Send question">↑</button>
    </form>
  </aside>
}
