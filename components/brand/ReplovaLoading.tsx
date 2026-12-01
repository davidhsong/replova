'use client'

import { useEffect, useState, type CSSProperties } from 'react'

const row: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 6, height: 24, color: '#6a7282',
  font: '400 12px/16px "Replova Inter", sans-serif',
}
const grid: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(3, 4px)', gap: 1 }
const dot: CSSProperties = {
  width: 4, height: 4, borderRadius: '50%', background: 'currentColor',
  opacity: .15, animation: 'replova-loader-pulse 650ms ease-in-out infinite',
}
const center: CSSProperties = { display: 'grid', placeItems: 'center', minHeight: 'min(64dvh, 32rem)' }
const viewportCenter: CSSProperties = {
  ...center, position: 'fixed', inset: 0, minHeight: '100dvh', zIndex: 10, background: '#fff',
}

export function ReplovaLoading({ label = 'Thinking...', delay = 0 }: { label?: string; delay?: number }) {
  const [visible, setVisible] = useState(delay === 0)
  useEffect(() => {
    if (!delay) return
    const timer = setTimeout(() => setVisible(true), delay)
    return () => clearTimeout(timer)
  }, [delay])
  if (!visible) return null
  return <div style={row} role="status">
    <style>{`
      @keyframes replova-loader-pulse {
        0%,62%,100% { opacity:.15 }
        18%,42% { opacity:.82 }
      }
      @media (prefers-reduced-motion:reduce) {
        [data-replova-loader-dot] { animation:none !important; opacity:.65 !important }
      }
    `}</style>
    <span style={grid} aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => <i key={i} data-replova-loader-dot
        style={{ ...dot, animationDelay: 90 * (i % 3 + Math.abs(Math.floor(i / 3) - 1)) + 'ms' }} />)}
    </span>{label}
  </div>
}

export function LoadingRegion({ viewport = false, label = 'Loading workspace…', delay = 0 }: { viewport?: boolean; label?: string; delay?: number }) {
  return <div style={viewport ? viewportCenter : center}><ReplovaLoading label={label} delay={delay} /></div>
}
