'use client'

import { useEffect, useRef, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import css from './FeedbackInbox.module.css'

type Item = { id: string; summary: ReactNode; href: string }

export function FeedbackDirectory({
  rows,
  selected,
  closeHref,
  detail,
  footer,
}: {
  rows: Item[]
  selected?: string
  closeHref: string
  detail: ReactNode
  footer: ReactNode
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const panel = useRef<HTMLElement>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const scroll = useRef({ workspace: 0, window: 0 })
  const previous = useRef(selected)
  function navigate(href: string) {
    start(() => router.replace(href, { scroll: false }))
  }
  useEffect(() => {
    if (selected) {
      panel.current?.focus({ preventScroll: true })
      if (window.matchMedia('(max-width: 760px)').matches) panel.current?.scrollIntoView({ block: 'start' })
    } else if (previous.current) {
      opener.current?.focus({ preventScroll: true })
      if (window.matchMedia('(max-width: 760px)').matches && opener.current) {
        opener.current.closest('[data-part="center"]')?.scrollTo(0, scroll.current.workspace)
        window.scrollTo(0, scroll.current.window)
      }
    }
    previous.current = selected
  }, [selected])
  return (
    <div className={css.directory} data-inspecting={Boolean(selected)} aria-busy={pending}>
      <div className={css.master}>
        <div className={css.columnHead}>
          <span>Rating</span>
          <span>Customer feedback</span>
          <span className={css.sourceColumn}>Location and device</span>
          <span>Received</span>
          <span className={css.statusColumn}>Review and analysis</span>
        </div>
        {rows.map((row) => {
          const active = selected === row.id
          function choose() {
            opener.current = document.getElementById('open-' + row.id) as HTMLButtonElement | null
            if (!selected)
              scroll.current = {
                workspace: opener.current?.closest('[data-part="center"]')?.scrollTop ?? 0,
                window: window.scrollY,
              }
            navigate(active ? closeHref : row.href)
          }
          return (
            <div
              className={css.row}
              data-expanded={active}
              key={row.id}
              onClick={(event) => {
                if (
                  event.target instanceof Element &&
                  !event.target.closest('a,button') &&
                  !window.getSelection()?.toString()
                )
                  choose()
              }}
            >
              {row.summary}
              <button
                id={'open-' + row.id}
                className={css.disclosure}
                type="button"
                aria-label={active ? 'Close response' : 'Open response'}
                aria-describedby={'excerpt-' + row.id}
                aria-expanded={active}
                aria-controls={active ? 'submission-detail' : undefined}
                onClick={choose}
              >
                ›
              </button>
            </div>
          )
        })}
        {footer}
      </div>
      {selected && (
        <aside
          id="submission-detail"
          className={css.detail}
          ref={panel}
          tabIndex={-1}
          aria-label="Submission details"
          onKeyDown={(event) => {
            if (event.key === 'Escape') navigate(closeHref)
          }}
        >
          <header className={css.detailHeader}>
            <h2>Submission details</h2>
            <button type="button" aria-label="Close details" onClick={() => navigate(closeHref)}>
              ×
            </button>
          </header>
          {detail}
        </aside>
      )}
    </div>
  )
}
