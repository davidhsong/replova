'use client'

import { HeadingText } from '@/components/HeadingText'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import { demoDataset, demoPlacements, demoProducts, monthlyDemoRatings, isDemoProduct, type DemoProduct } from '@/lib/homeDemo'
import PlacementReport from '@/components/dashboard/PlacementReport'
import WorkspaceFrame from '@/components/dashboard/shell/WorkspaceFrame'
import { FeedbackTrend, MetricTable } from '@/components/dashboard/shell/FeedbackTrend'
import layout from '@/components/dashboard/shell/Overview.module.css'
import { IconUsers, IconMessage, IconBook } from '@/components/icons'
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

const sections = ['Overview', 'Feedback', 'Themes'] as const
const icons = [IconUsers, IconMessage, IconBook]
type Section = typeof sections[number]

function ProductOverview({ product, section, navigate }: {product: DemoProduct; section: Section; navigate: (section: Section) => void}) {
  const [rating, setRating] = useState('all')
  const sample = demoDataset[product]
  const rows = sample.observations.filter(row => rating === 'all' || row.rating === Number(rating))
  const comments = rows.filter(row=>row.comment).reverse()
  const themes = [...new Set(comments.map(row => row.theme))]
  const monthly = monthlyDemoRatings(rows)
  const average = rows.length ? (rows.reduce((sum, row) => sum + row.rating, 0) / rows.length).toFixed(1) : '—'
  return <div className={layout.overview}>
    <h2 className={layout.title}>{sample.title}</h2>
    <nav className={layout.tabs} aria-label="Demo views">{sections.map(name => <button key={name} aria-current={name === section ? 'page' : undefined} onClick={() => navigate(name)}>{name}</button>)}</nav>
    {section==='Feedback' && <PlacementReport data={demoPlacements} branch="Sample Downtown branch" dates="Dec 2–31, 2025 · All devices · Fictional data" />}
    <div className={layout.filter}><span>Jan–Dec 2025 · Sample feedback</span><span>{sample.source}</span>
      <select aria-label="Filter demo ratings" value={rating} onChange={e => setRating(e.target.value)}>
        <option value="all">All ratings</option>{[5,4,3,2,1].map(n => <option key={n} value={n}>{n} / 5</option>)}
      </select>
    </div>
    {section === 'Overview' ? <div className={layout.columns}>
      <article className={layout.card}><h3>Feedback trend</h3>
        {rows.length ? <FeedbackTrend monthly={monthly} ratings={rows.map(row => row.rating)} /> : <p>No responses match this rating.</p>}
        <h3>What customers mentioned</h3><p>{sample.description}</p>
        {comments.slice(0,2).map(row => <blockquote key={row.comment}>{row.comment}</blockquote>)}
        <button className={layout.fullButton} onClick={() => navigate('Feedback')}>View feedback</button>
      </article>
      <div><MetricTable rows={[[ 'Responses',rows.length ],['Average rating', average],['Themes',themes.length],['Five-star ratings',rows.filter(r => r.rating === 5).length]]} />
        <section className={layout.list}><h3>Feedback themes</h3>{themes.map(theme => <p key={theme}>{theme} · {rows.filter(r => r.theme === theme).length}</p>)}</section>
      </div>
    </div> : <section className={layout.card}><h3>{section === 'Themes' ? 'Feedback themes' : 'Recent feedback'}</h3>
      {section === 'Themes' ? themes.map(theme => <p key={theme}>{theme} · {rows.filter(r => r.theme === theme).length}</p>) :
        rows.slice().reverse().map((row,index) => <blockquote key={index}><small>{row.date}</small> <b>{row.rating}/5</b> · {row.comment || 'Rating only'}</blockquote>)}
      {!rows.length && <p>No responses match this rating.</p>}
    </section>}
  </div>
}

export function FeedbackDashboard() {
  const stored = useSyncExternalStore(subscribePreference, readPreference, (): DemoProduct => 'Dot')
  const [preference, setPreference] = useState<DemoProduct | null>(null)
  const preferred = preference ?? stored
  const [selected, select] = useState<DemoProduct | null>(null)
  const product = selected ?? preferred
  const [section, setSection] = useState<Section>('Overview')
  const [settings, setSettings] = useState(false)
  const [signedOut, setSignedOut] = useState(false)
  const [profile, setProfile] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = frame.current
    if (!el) return
    const size = () => el.style.setProperty('--preview-scale', String(el.clientWidth / 1520))
    size()
    const resize = new ResizeObserver(size)
    resize.observe(el)
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        if (el.dataset.enter === 'waiting')
          el.dataset.enter = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'done' : 'true'
        observer.disconnect()
      }
    })
    observer.observe(el)
    return () => { resize.disconnect(); observer.disconnect() }
  }, [])
  function navigate(name: Section) { setSection(name); setSettings(false); setProfile(false) }

  const sidebar = <aside className={styles.sidebar}>
    <div className={styles.brand}><ReplovaLogo height={20} eager /></div>
    <ProductPicker label="Product" value={product} onSelect={name => { select(name); navigate('Overview') }} />
    <nav aria-label="Demo navigation">{sections.map((name,i) => {
      const Icon = icons[i]
      return <button key={name} data-close-navigation aria-label={name} aria-current={!settings && section === name ? 'page' : undefined} onClick={() => navigate(name)}><Icon s={16}/><span>{name}</span></button>
    })}</nav>
    <div className={styles.profile}>
      {profile && <div><button data-close-navigation onClick={() => { setSettings(true); setProfile(false) }}>Settings</button>
        <button onClick={() => { setSignedOut(true); setProfile(false); navigate('Overview') }}>Sign out</button></div>}
      <button aria-label="Demo profile" aria-expanded={profile} onClick={() => setProfile(!profile)}><b>Demo guest</b><span>Sample workspace</span></button>
    </div>
  </aside>
  return <div className={`feedback-demo ${styles.preview}`} data-preview="" data-enter="waiting" ref={frame} aria-label="Interactive product demo"
    onAnimationEnd={event => {
      if (event.target instanceof HTMLElement && event.target.hasAttribute('data-assistant-open'))
        event.currentTarget.dataset.enter = 'done'
    }}
    onFocusCapture={event => { event.currentTarget.dataset.enter = 'done' }}
    onPointerDownCapture={event => { event.currentTarget.dataset.enter = 'done' }}>
    {signedOut ? <div className={styles.signedOut}><ReplovaLogo height={28}/><h2><HeadingText>Demo session ended</HeadingText></h2>
      <button onClick={() => { select(preferred); setSignedOut(false) }}>Restart demo</button></div> :
      <div className={styles.stage}><WorkspaceFrame sidebar={sidebar} workspaceName="Demo workspace" product={product}>
        {settings ? <div className={styles.settings}><h2>Demo settings</h2>
          <ProductPicker label="Starting product" value={preferred} onSelect={name => {
            setPreference(name)
            try { localStorage.setItem(preferenceKey, name) } catch { /* Use the preference for this session. */ }
          }} /><button onClick={() => setSettings(false)}>Done</button></div> :
          <ProductOverview key={product} product={product} section={section} navigate={navigate} />}
      </WorkspaceFrame></div>}
  </div>
}
