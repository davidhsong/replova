'use client'

import { useEffect, useState } from 'react'

export function RotatingHeroWord() {
  const [step, setStep] = useState(0)

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    let timer: number | undefined
    function update() {
      window.clearInterval(timer)
      if (preference.matches) setStep(0)
      else timer = window.setInterval(() => setStep(current => current + 1), 3600)
    }
    update()
    preference.addEventListener('change', update)
    return () => {
      window.clearInterval(timer)
      preference.removeEventListener('change', update)
    }
  }, [])

  return <span className="hero-word-slot" aria-hidden="true">
    <span key={step} className={step > 0 ? 'hero-word-enter' : undefined}>{step % 2 ? 'review' : 'feedback'}</span>
  </span>
}
