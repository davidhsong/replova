'use client'

import { useId, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'
import styles from './WorkspaceViews.module.css'

export function PlaybookStepNotes({ note, placeholder, suggestion }: {
  note?: string
  placeholder: string
  suggestion?: string
}) {
  const input = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const [hasNote, setHasNote] = useState(Boolean(note?.trim()))
  const { pending } = useFormStatus()

  function startDraft() {
    const field = input.current
    if (!field || field.value.trim() || !suggestion) return
    field.value = `Proposed change: ${suggestion}`.slice(0, field.maxLength)
    setHasNote(true)
    field.focus({ preventScroll: true })
    field.setSelectionRange(field.value.length, field.value.length)
  }

  return <div className={styles.stepNotes}>
    <div className={styles.stepNotesHeading}>
      <label htmlFor={id}>Step notes <small>Optional</small></label>
      {suggestion && <button type="button" className={styles.button} onClick={startDraft} disabled={hasNote || pending}>Use suggested action in notes</button>}
    </div>
    <textarea id={id} ref={input} name="note" rows={2} maxLength={1000} defaultValue={note} placeholder={placeholder}
      onChange={event => setHasNote(Boolean(event.currentTarget.value.trim()))} />
  </div>
}
