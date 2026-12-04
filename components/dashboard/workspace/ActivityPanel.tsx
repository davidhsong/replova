'use client'

import { useEffect, useId, useRef, type ReactNode } from 'react'
import styles from './ActivityPanel.module.css'

export function ActivityPanel({ title, children, initiallyOpen = false }: {
  title: string; children: ReactNode; initiallyOpen?: boolean
}) {
  const panel = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    if (initiallyOpen && !panel.current?.open) panel.current?.showModal()
  }, [initiallyOpen])
  return <div className={styles.root}>
    <button type="button" className={styles.trigger} aria-haspopup="dialog" onClick={() => panel.current?.showModal()}>{title} <span aria-hidden="true">↗</span></button>
    <dialog ref={panel} aria-labelledby={heading} className={styles.panel} onClick={e => {
      if (e.target === e.currentTarget) {
        const bounds = e.currentTarget.getBoundingClientRect()
        if (e.clientX < bounds.left || e.clientX > bounds.right) panel.current?.close()
      }
    }}>
      <header><h2 id={heading}>{title}</h2><button type="button" onClick={() => panel.current?.close()} aria-label="Close panel">×</button></header>
      <div className={styles.entries}>{children}</div>
    </dialog>
  </div>
}
