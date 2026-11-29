'use client'

import { Children, type PointerEvent, type ReactNode, useEffect, useRef } from 'react'

const hoverQuery = '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'

export function ResearchDeck({ children }: { children: ReactNode }) {
  const grid = useRef<HTMLDivElement>(null)

  function reset() {
    const group = grid.current
    if (!group?.hasAttribute('data-stacked')) return
    group.removeAttribute('data-stacked')
    group.querySelector('[data-top]')?.removeAttribute('data-top')
  }

  useEffect(() => {
    const element = grid.current
    if (!element) return
    const media = matchMedia(hoverQuery)
    const observer = new ResizeObserver(reset)
    observer.observe(element)
    media.addEventListener('change', reset)
    return () => {
      observer.disconnect()
      media.removeEventListener('change', reset)
    }
  }, [])

  function stack(event: PointerEvent<HTMLDivElement>) {
    const group = event.currentTarget
    if (event.pointerType !== 'mouse' || group.children.length < 2 || group.hasAttribute('data-stacked')
      || !matchMedia(hoverQuery).matches) return
    const link = (event.target as Element).closest('a')
    if (!link || !group.contains(link)) return
    const bounds = group.getBoundingClientRect()
    let depth = 0
    for (const slot of Array.from(group.children)) {
      const card = slot.firstElementChild as HTMLAnchorElement
      const rect = slot.getBoundingClientRect()
      const offset = card === link ? 0 : ++depth * 5
      card.style.setProperty('--deck-x', (bounds.left + (bounds.width - rect.width) / 2 - rect.left + offset) + 'px')
      card.style.setProperty('--deck-y', (bounds.top + (bounds.height - rect.height) / 2 - rect.top + offset) + 'px')
      card.style.setProperty('--deck-z', String(group.children.length - depth))
    }
    link.setAttribute('data-top', '')
    group.setAttribute('data-stacked', '')
  }

  return <div ref={grid} className="research-proof-grid" onPointerOver={stack}
    onPointerLeave={reset} onPointerCancel={reset} onKeyDownCapture={reset}
    onFocusCapture={event => { if (event.target.matches(':focus-visible')) reset() }}>
    {Children.map(children, child => <div className="research-slot">{child}</div>)}
  </div>
}
