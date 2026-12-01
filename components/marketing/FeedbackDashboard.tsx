'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import styles from './FeedbackDashboard.module.css'

export function FeedbackDashboard({ overview, highlights }: { overview:ReactNode; highlights:ReactNode }) {
  const frame = useRef<HTMLElement>(null)
  useEffect(() => {
    const element = frame.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      element.dataset.enter = 'true'
      observer.disconnect()
    },{ threshold:.1 })
    observer.observe(element)
    return () => observer.disconnect()
  },[])
  return <section className={styles.preview} data-preview="" data-enter="waiting" ref={frame} aria-label="Replova overview preview">
    <header><strong>Replova overview</strong><span>Illustrative data</span></header>
    <div className={styles.panels}>
      <div className={styles.overview}>{overview}</div>
      <div className={styles.highlights}>{highlights}</div>
    </div>
  </section>
}
