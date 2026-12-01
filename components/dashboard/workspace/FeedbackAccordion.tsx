'use client'

import { useState, type ReactNode } from 'react'
import styles from './WorkspaceViews.module.css'

export function FeedbackAccordion({ rows, initiallyOpen }: {
  rows: { id: string; summary: ReactNode; detail: ReactNode }[]
  initiallyOpen?: string
}) {
  const [open, setOpen] = useState(initiallyOpen)
  return rows.map(({ id, summary, detail }) => {
    const expanded = open === id
    return <div className={styles.response} data-expanded={expanded} key={id}>
      <button type="button" className={styles.responseToggle} aria-expanded={expanded}
        aria-controls={'feedback-' + id} onClick={() => setOpen(expanded ? undefined : id)}>{summary}</button>
      <div id={'feedback-' + id} className={styles.responseCollapse} aria-hidden={!expanded} inert={!expanded}>
        <div>{detail}</div>
      </div>
    </div>
  })
}
