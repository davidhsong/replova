'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { trackIndustry } from './industryAnalytics'

export function DropdownInteraction({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [mode, setMode] = useState<'closed' | 'hover' | 'button'>('closed')
  const open = mode !== 'closed'

  function cancelLeave() {
    if (leaveTimer.current) clearTimeout(leaveTimer.current)
    leaveTimer.current = null
  }

  useEffect(() => cancelLeave, [])

  useEffect(() => {
    if (!open) return
    if (label === 'Solutions') trackIndustry('industry_menu_open')
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setMode('closed')
    }
    function switchMenu(event: PointerEvent) {
      const target = event.target as Element
      if (event.pointerType === 'mouse' && target.closest('.nav-dropdown')
        && !root.current?.contains(target) && !root.current?.querySelector('.nav-popover :focus')) {
        cancelLeave()
        setMode('closed')
      }
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMode('closed')
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('pointerover', switchMenu)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('pointerover', switchMenu)
      document.removeEventListener('keydown', escape)
    }
  }, [open, label])

  return <div className="nav-dropdown" ref={root} data-open={open}
    onPointerEnter={event => {
      cancelLeave()
      if (event.pointerType === 'mouse' && !open) setMode('hover')
    }}
    onPointerLeave={() => {
      if (mode !== 'hover') return
      leaveTimer.current = setTimeout(() => {
        if (!root.current?.contains(document.activeElement)) setMode('closed')
      }, 90)
    }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setMode('closed') }}
    onKeyDown={event => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      event.preventDefault()
      const links = [...event.currentTarget.querySelectorAll<HTMLAnchorElement>('.nav-popover a')]
      const index = links.findIndex(link => link === event.target)
      const next = event.key === 'ArrowDown'
        ? (index + 1) % links.length
        : (index <= 0 ? links.length - 1 : index - 1)
      cancelLeave()
      flushSync(() => setMode('button'))
      links[next]?.focus()
    }}>
    <button className="nav-dropdown-trigger" type="button" ref={trigger} aria-expanded={open} aria-controls={id}
      onClick={() => {
        cancelLeave()
        setMode(mode === 'button' ? 'closed' : 'button')
      }}>
      {label}<svg className="nav-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
    </button>
    <div className="nav-popover" id={id} aria-label={label + ' menu'} aria-hidden={!open} inert={!open}
      onClick={event => {
        const link = (event.target as HTMLElement).closest('a')
        if (!link) return
        if (link.dataset.industry) trackIndustry('industry_select', link.dataset.industry)
        setMode('closed')
      }}>{children}</div>
  </div>
}
