'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import styles from './FeedbackDashboard.module.css'

export function FeedbackDashboard({ overview, sidebar, assistant }: {
  overview:ReactNode; sidebar:ReactNode; assistant:ReactNode;
}) {
  const frame = useRef<HTMLElement>(null)
  useEffect(() => {
    const element = frame.current
    if (!element) return
    const size = () => element?.style.setProperty('--demo-scale', String(element.clientWidth / 1080))
    size()
    const resize = new ResizeObserver(size)
    resize.observe(element)
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      element.dataset.enter = 'true'
      observer.disconnect()
    },{ threshold:.1 })
    observer.observe(element)
    return () => { observer.disconnect(); resize.disconnect() }
  },[])
  return <section className={styles.preview} data-preview="" data-enter="waiting" ref={frame} aria-label="Replova overview preview">
    <div className={styles.canvas}>
      <aside className={styles.sidebar}>{sidebar}</aside>
      <div className={styles.overview}>{overview}</div>
      <aside className={styles.assistant} aria-label="Replova AI demo">{assistant}</aside>
    </div>
  </section>
}
