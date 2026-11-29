'use client'

import { HeadingText } from '@/components/HeadingText'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import { demoDataset, demoProducts, isDemoProduct, type DemoProduct } from '@/lib/homeDemo'
import { DemoChat } from './DemoChat'
import styles from './FeedbackDashboard.module.css'

const preferenceKey = 'replova.homeDemo.startingProduct'
function readPreference(): DemoProduct {
  try {
    const value = localStorage.getItem(preferenceKey)
    if (isDemoProduct(value)) return value
  } catch { /* Storage can be disabled in a private session. */ }
  return 'Dot'
}
function subscribePreference(listener: () => void) {
  window.addEventListener('storage', listener)
  return () => window.removeEventListener('storage', listener)
}

function ProductPicker({ label, value, onSelect }: {
  label: string; value: DemoProduct; onSelect: (product: DemoProduct) => void
}) {
  return <label className={styles.picker}>{label}
    <select value={value} onChange={event => {
      if (isDemoProduct(event.target.value)) onSelect(event.target.value)
    }}>
      {demoProducts.map(name => <option value={name} key={name}>Replova {name}</option>)}
    </select>
  </label>
}

function ProductOverview({ product }: { product: DemoProduct }) {
  const sample = demoDataset[product]
  const rows = sample.observations
  const themes = Array.from(new Set(rows.map(item => item.theme)))
  const average = rows.reduce((sum, row) => sum + row.rating, 0) / rows.length
  return <>
    <div className="demo-bar">Demo workspace / Replova {product}</div>
    <div className="demo-body"><small>{sample.source}</small><h2><HeadingText>{sample.title}</HeadingText></h2>
      <p className={styles.description}>{sample.description}</p>
      <div className="demo-metrics">
        <div><small>Responses</small><b>{rows.length}</b></div>
        <div><small>Avg. rating</small><b>{average.toFixed(1)} <em>/ 5</em></b></div>
        <div><small>Themes</small><b>{themes.length}</b></div>
      </div>
      <h3><HeadingText>Feedback themes</HeadingText></h3>
      <div className={styles.themes}>{themes.map(theme => <span key={theme}>{theme} · {rows.filter(row => row.theme === theme).length}</span>)}</div>
      <h3><HeadingText>Recent feedback</HeadingText></h3>
      {rows.map(row => <div className="demo-line" key={row.comment}><b>{row.rating}/5</b>{row.comment}</div>)}
    </div>
  </>
}

export function FeedbackDashboard() {
  const stored = useSyncExternalStore(subscribePreference, readPreference, (): DemoProduct => 'Dot')
  const [preference, setPreference] = useState<DemoProduct | null>(null)
  const preferred = preference ?? stored
  const [selected, select] = useState<DemoProduct | null>(null)
  const product = selected ?? preferred
  const [settings, setSettings] = useState(false)
  const [signedOut, setSignedOut] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = frame.current
    if (!el) return
    if (!window.matchMedia('(min-width: 810px) and (prefers-reduced-motion: no-preference)').matches) return
    el.dataset.enter = 'waiting'
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        el.dataset.enter = 'true'
        observer.disconnect()
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return <div ref={frame} className="feedback-demo" aria-label="Interactive product demo"
    onAnimationEnd={event => {
      if (event.target === event.currentTarget && event.animationName === 'demo-columns') {
        event.currentTarget.dataset.enter = 'done'
      }
    }}>
    {signedOut ? <div className={styles.signedOut}>
      <ReplovaLogo variant="icon" height={30} decorative />
      <h2><HeadingText>Demo session ended</HeadingText></h2>
      <button type="button" onClick={() => { select(preferred); setSignedOut(false) }}>Restart demo</button>
    </div> : <>
      <aside className={`demo-rail ${styles.sidebar}`}>
        <ReplovaLogo height={24} />
        <ProductPicker label="Product" value={product} onSelect={name => { select(name); setSettings(false) }} />
        <div className={styles.profile}><strong>Demo guest</strong>
          <button type="button" aria-expanded={settings} aria-controls="demo-work"
            onClick={() => { select(product); setSettings(!settings) }}>Settings</button>
          <button type="button" onClick={() => { setSettings(false); setSignedOut(true) }}>Sign out</button>
        </div>
      </aside>
      <div id="demo-work" className={`demo-work ${styles.work}`}>
        {settings ? <div className={styles.settings}><h2><HeadingText>Demo settings</HeadingText></h2>
          <ProductPicker label="Starting product" value={preferred} onSelect={name => {
            setPreference(name)
            try { localStorage.setItem(preferenceKey, name) } catch { /* The preference still applies to this demo. */ }
          }} />
          <button type="button" onClick={() => setSettings(false)}>Done</button>
        </div> : <ProductOverview product={product} />}
      </div>
      <DemoChat product={product} />
    </>}
  </div>
}
