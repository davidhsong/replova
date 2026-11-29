'use client'

import { useEffect, useRef, useState } from 'react'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import { visits } from './VisitSample'
import styles from './VisitWorkflow.module.css'

export function SampleForm() {
  const [sent, setSent] = useState(false)
  return (
    <div role="form" className={styles.form} aria-label="Downtown sample feedback form"
      onChange={() => setSent(false)}>
      <ReplovaLogo height={24} />
      <fieldset>
        <legend>How was your visit?</legend>
        <div className={styles.ratings}>
          {[1, 2, 3, 4, 5].map(value => (
            <label key={value}>
              <input type="radio" name="rating" value={value} defaultChecked={value === visits[0].rating}
                aria-label={`${value} out of 5`} />
              <span>{value}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label>Comment (optional)
        <textarea rows={3} defaultValue={visits[0].comment} />
      </label>
      <button type="button" onClick={() => setSent(true)}>Send feedback</button>
      <small role="status">{sent ? 'Sample feedback received.' : 'Sample data · Downtown'}</small>
    </div>
  )
}

export function IllustrativeChart() {
  const bars = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const chart = bars.current
    if (!chart || !window.IntersectionObserver || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      chart.classList.add('story-bars-visible')
      observer.disconnect()
    })
    observer.observe(chart)
    return () => observer.disconnect()
  }, [])

  return (
    <figure className={styles.chart}>
      <div className={styles.bars} ref={bars} role="img" aria-label="Six illustrative bars increasing from left to right">
        {[23, 36, 48, 62, 79, 100].map(height => <i key={height} style={{ height: height + '%' }} />)}
      </div>
      <figcaption>Illustrative trend</figcaption>
    </figure>
  )
}
