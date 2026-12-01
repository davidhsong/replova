'use client'

import { useEffect, useRef, useState } from 'react'

export function RotatingHeroWord() {
  const [showReview, setShowReview] = useState(false)
  const phraseRef = useRef<HTMLSpanElement>(null)
  const feedbackRef = useRef<HTMLSpanElement>(null)
  const reviewRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const phrase = phraseRef.current!
    const feedback = feedbackRef.current!
    const review = reviewRef.current!

    function measure() {
      const difference = feedback.getBoundingClientRect().width - review.getBoundingClientRect().width
      phrase.style.setProperty('--hero-word-shift', `${difference / 2}px`)
    }

    const observer = new ResizeObserver(measure)
    observer.observe(feedback)
    observer.observe(review)
    measure()

    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    let timer: number | undefined
    function update() {
      window.clearInterval(timer)
      if (preference.matches) setShowReview(false)
      else timer = window.setInterval(() => setShowReview(current => !current), 3600)
    }
    update()
    preference.addEventListener('change', update)
    return () => {
      observer.disconnect()
      window.clearInterval(timer)
      preference.removeEventListener('change', update)
    }
  }, [])

  return <>
    <span className="sr-only">Turn every feedback submission or review into</span>
    <span ref={phraseRef} className="hero-rotating-phrase" data-review={showReview} aria-hidden="true">
      <span className="hero-word-prefix">Turn every</span>{' '}
      <span className="hero-word-slot">
        <span ref={feedbackRef} className="hero-word-feedback">feedback</span>
        <span ref={reviewRef} className="hero-word-review">review</span>
      </span>{' '}
      <span className="hero-word-suffix">into</span>
    </span>
  </>
}
