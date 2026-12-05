'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import styles from './ReplovaLoading.module.css'

const row: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 6, height: 24, color: '#6a7282',
  font: '400 12px/16px var(--interface-face, sans-serif)',
}
const center: CSSProperties = { display: 'grid', placeItems: 'center', minHeight: 'min(64dvh, 32rem)' }
const viewportCenter: CSSProperties = {
  ...center, position: 'fixed', inset: 0, minHeight: '100dvh', zIndex: 10, background: '#fff',
}

export function LoadingDots() {
  return <span className={styles.dots} aria-hidden="true"><i /><i /><i /></span>
}

export function ReplovaLoading({ label = 'Thinking...', delay = 0 }: { label?: string; delay?: number }) {
  const [visible, setVisible] = useState(delay === 0)
  useEffect(() => {
    if (!delay) return
    const timer = setTimeout(() => setVisible(true), delay)
    return () => clearTimeout(timer)
  }, [delay])
  if (!visible) return null
  return <div style={row} role="status"><LoadingDots />{label}</div>
}

export function LoadingRegion({ viewport = false, label = 'Loading workspace…', delay = 0 }: { viewport?: boolean; label?: string; delay?: number }) {
  return <div style={viewport ? viewportCenter : center}><ReplovaLoading label={label} delay={delay} /></div>
}
