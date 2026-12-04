'use client'

import { useEffect, useRef } from 'react'
import styles from './FeedbackDashboard.module.css'

export function FeedbackDashboard() {
  const frame = useRef<HTMLElement>(null)
  useEffect(() => {
    const element = frame.current
    if (!element) return
    const size = () => element.style.setProperty('--demo-scale', String(element.clientWidth / 1440))
    size()
    const resize = new ResizeObserver(size)
    resize.observe(element)
    return () => resize.disconnect()
  },[])
  return <section ref={frame} className={styles.preview} data-preview="" aria-label="Replova overview preview">
    <iframe className={styles.canvas} src="/dashboard-preview/frame" title="Replova dashboard demo" loading="eager" />
  </section>
}
