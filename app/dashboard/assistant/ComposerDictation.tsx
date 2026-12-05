'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './Workspace.module.css'

type Recognition = EventTarget & {
  lang: string
  processLocally: boolean
  start(): void
  stop(): void
  abort(): void
}

type RecognitionConstructor = new () => Recognition
type SpeechWindow = Window & {
  SpeechRecognition?: RecognitionConstructor
  webkitSpeechRecognition?: RecognitionConstructor
}
type Result = Event & { results: ArrayLike<ArrayLike<{ transcript: string }>> }

export function ComposerDictation({ disabled, onTranscript }: {
  disabled: boolean
  onTranscript: (text: string) => void
}) {
  const active = useRef<Recognition | null>(null)
  const [listening, setListening] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => () => active.current?.abort(), [])
  useEffect(() => {
    if (disabled) active.current?.abort()
  }, [disabled])

  function toggle() {
    if (active.current) {
      active.current.stop()
      return
    }
    const speechWindow = window as SpeechWindow
    const SpeechRecognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
    const recognition = SpeechRecognition && new SpeechRecognition()
    if (!recognition || !('processLocally' in recognition)) {
      setNotice('On-device dictation is unavailable in this browser.')
      return
    }
    setNotice('')
    recognition.lang = navigator.language || 'en-US'
    recognition.processLocally = true
    recognition.addEventListener('result', event => {
      if (active.current !== recognition) return
      const words = Array.from((event as Result).results, alternatives => alternatives[0]?.transcript ?? '')
      const transcript = words.join(' ').trim()
      if (transcript) onTranscript(transcript)
    })
    recognition.addEventListener('end', () => {
      if (active.current !== recognition) return
      active.current = null
      setListening(false)
    })
    recognition.addEventListener('error', () => {
      if (active.current !== recognition) return
      setNotice('Dictation ended. Check microphone access and your on-device language settings.')
    })
    try {
      active.current = recognition
      recognition.start()
      setListening(true)
    } catch {
      active.current = null
      setNotice('Could not start dictation.')
    }
  }

  return <>
    <button className={styles.composerIcon} type="button" aria-label={listening ? 'Stop dictation' : 'Dictate question'}
      title={listening ? 'Stop dictation' : 'Dictate question'} onClick={toggle} disabled={disabled} aria-pressed={listening}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="2.5" width="6" height="10" rx="3"/><path d="M4.5 9.5v.5a5.5 5.5 0 0 0 11 0v-.5M10 15.5v2.5m-3 0h6"/></svg>
    </button>
    {notice && <p className={styles.dictationNotice} role="status">{notice}</p>}
  </>
}
