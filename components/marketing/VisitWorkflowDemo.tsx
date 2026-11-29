'use client'

import { HeadingText } from '@/components/HeadingText'
import { useEffect, useRef, useState } from 'react'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import styles from './VisitWorkflow.module.css'

export function SampleForm() {
  const [sent, setSent] = useState(false)
  return (
    <div role="form" className={styles.form} aria-label="Demo feedback form"
      onChange={() => setSent(false)}>
      <ReplovaLogo height={24} />
      <fieldset>
        <legend><HeadingText>How was your visit?</HeadingText></legend>
        <div className={styles.ratings}>
          {[1, 2, 3, 4, 5].map(value => (
            <label key={value}>
              <input type="radio" name="rating" value={value}
                aria-label={`${value} out of 5`} />
              <span>{value}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label>Comment (optional)
        <textarea rows={3} placeholder="Share your experience…" />
      </label>
      <button type="button" onClick={() => setSent(true)}>Send feedback</button>
      <small role="status">{sent ? 'Demo feedback received.' : 'Demo form'}</small>
    </div>
  )
}

export function IllustrativeChart() {
  const bars = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const chart = bars.current
    if (!chart || !window.IntersectionObserver || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    chart.dataset.observed = 'true'
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.intersectionRatio >= 0.2) chart.classList.add('story-bars-visible')
        else if (!entry.isIntersecting) chart.classList.remove('story-bars-visible')
      }
    }, { threshold: [0, 0.2] })
    observer.observe(chart)
    function resume(event: PageTransitionEvent) {
      if (!event.persisted || !chart) return
      chart.classList.remove('story-bars-visible')
      observer.unobserve(chart)
      observer.observe(chart)
    }
    window.addEventListener('pageshow', resume)
    return () => {
      window.removeEventListener('pageshow', resume)
      observer.disconnect()
      delete chart.dataset.observed
    }
  }, [])

  return (
    <figure className={styles.chart}>
      <div className={styles.bars} ref={bars} role="img" aria-label="Six illustrative bars increasing from left to right">
        {[23, 36, 48, 62, 79, 100].map(height => <i key={height} style={{ height: height + '%' }} />)}
      </div>
      <figcaption>Feedback trends</figcaption>
    </figure>
  )
}
