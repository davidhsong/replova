'use client'

import Image from 'next/image'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import styles from './FooterSocials.module.css'

type Profile = {
  name: string
  href: string
  preview: string | null
  width: number
  height: number
  icon: ReactNode
}

const connectorWidth = 44
const cardOffset = 14
const maxCardWidth = 200

function Preview({ profile }: { profile: Profile }) {
  const panel = useRef<HTMLSpanElement>(null)
  const [failed, setFailed] = useState(false)

  useLayoutEffect(() => {
    const overlay = panel.current!
    const link = overlay.parentElement!
    const footer = link.closest('footer')!
    const brand = link.closest('.lp-footer-brand')!
    const image = overlay.querySelector('img')

    function place() {
      const rect = link.getBoundingClientRect()
      const bounds = footer.getBoundingClientRect()
      const column = brand.getBoundingClientRect()
      const center = rect.left + rect.width / 2
      const margin = 8
      const right = Math.min(column.right, bounds.right, document.documentElement.clientWidth) - center - margin - connectorWidth
      const left = center - Math.max(column.left, bounds.left, 0) - margin - connectorWidth
      const flipX = right < maxCardWidth && left > right
      const width = Math.min(maxCardWidth, flipX ? left : right)
      const below = Math.min(bounds.bottom, window.innerHeight) - rect.bottom - margin - cardOffset
      const above = rect.top - Math.max(bounds.top, 0) - margin - cardOffset
      const ratio = image?.naturalWidth ? image.naturalWidth / image.naturalHeight : profile.width / profile.height
      const height = image ? (width - 2) / ratio + 2 : 48
      const flipY = below < height && above > below
      const availableHeight = flipY ? above : below

      overlay.dataset.left = String(flipX)
      overlay.dataset.above = String(flipY)
      overlay.style.setProperty('--card-width', Math.max(1, image ? Math.min(width, (availableHeight - 2) * ratio + 2) : width) + 'px')
    }

    place()
    const observer = new ResizeObserver(place)
    observer.observe(brand)
    observer.observe(footer)
    image?.addEventListener('load', place)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      observer.disconnect()
      image?.removeEventListener('load', place)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [profile, failed])

  return <span ref={panel} className={styles.overlay} aria-hidden="true" style={{ paddingInlineStart: connectorWidth, paddingBlockStart: cardOffset }}>
    <svg className={styles.line} width={connectorWidth} height="32" viewBox="0 0 44 32" fill="none">
      <path d="M0 0 L25 30 H44" pathLength="1" />
    </svg>
    <span className={styles.card}>
      {profile.preview && !failed
        ? <Image src={profile.preview} width={profile.width} height={profile.height} alt="" unoptimized loading="eager" onError={() => setFailed(true)} />
        : <span className={styles.label}>Replova on {profile.name}</span>}
    </span>
  </span>
}

export function FooterSocials({ profiles }: { profiles: Profile[] }) {
  const [hovered, setHovered] = useState<string | null>(null)
  const [focused, setFocused] = useState<string | null>(null)
  const leaveTimer = useRef<number | undefined>(undefined)
  const active = hovered ?? focused

  useEffect(() => () => window.clearTimeout(leaveTimer.current), [])

  useEffect(() => {
    if (!active) return
    function dismiss(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setHovered(null)
        setFocused(null)
      }
    }
    document.addEventListener('keydown', dismiss)
    return () => document.removeEventListener('keydown', dismiss)
  }, [active])

  return <div className="lp-footer-socials">
    {profiles.map(profile => <a key={profile.name} className={styles.link}
      href={profile.href} target="_blank" rel="noopener noreferrer" aria-label={'Visit Replova on ' + profile.name}
      onPointerEnter={event => {
        window.clearTimeout(leaveTimer.current)
        if (event.pointerType !== 'touch') setHovered(profile.name)
      }}
      onPointerLeave={() => {
        leaveTimer.current = window.setTimeout(() => setHovered(null), 120)
      }}
      onFocus={event => {
        if (event.currentTarget.matches(':focus-visible')) {
          setHovered(null)
          setFocused(profile.name)
        }
      }}
      onBlur={() => setFocused(null)}
    >
      {profile.icon}
      {active === profile.name && <Preview profile={profile} />}
    </a>)}
  </div>
}
