'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Citation, Inspection } from '@/lib/citations'
import css from './Evidence.module.css'

export function CitationButton({
  citation,
  children,
  finding,
  retrievedAt,
  classification,
}: {
  citation: Citation | undefined
  children?: React.ReactNode
  finding?: string
  retrievedAt?: string
  classification?: string
}) {
  const [open, setOpen] = useState(false)
  return citation ? (
    <>
      <button type="button" className={css.reference} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {children || 'Inspect evidence'}
      </button>
      {open &&
        createPortal(
          <Inspector
            citation={citation}
            finding={finding}
            classification={classification}
            retrievedAt={retrievedAt}
            close={() => setOpen(false)}
          />,
          document.body,
        )}
    </>
  ) : (
    <small className={css.muted}>Source unavailable</small>
  )
}
function Inspector({
  citation,
  finding,
  retrievedAt,
  classification,
  close,
}: {
  citation: Citation
  finding?: string
  retrievedAt?: string
  classification?: string
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    title = useId()
  const [record, setRecord] = useState<Inspection | null>(null),
    [error, setError] = useState('')
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    const controller = new AbortController()
    async function load() {
      const response = await fetch(
        '/api/dashboard/evidence?' + new URLSearchParams({ source: JSON.stringify(citation) }),
        { signal: controller.signal, cache: 'no-store' },
      )
      if (!response.ok || response.redirected)
        throw new Error('This source is unavailable or your access has changed.')
      setRecord(await response.json())
    }
    load().catch((e) => {
      if (!controller.signal.aborted) setError(e.message || 'Unable to load evidence.')
    })
    return () => {
      controller.abort()
      el.close()
    }
  }, [citation])
  return (
    <dialog
      ref={dialog}
      className={css.panel}
      aria-labelledby={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current && e.clientX < dialog.current.getBoundingClientRect().left) close()
      }}
    >
      <header>
        <h2 id={title}>Source inspection</h2>
        <button type="button" onClick={close} aria-label="Close source inspection">
          ×
        </button>
      </header>
      {error ? (
        <p role="status">{error}</p>
      ) : !record ? (
        <p role="status">Retrieving source…</p>
      ) : (
        <>
          <article>
            <small>
              {citation.type.replace(/-/g, ' ')} · {record.locationName}
            </small>
            <h3>{record.title}</h3>
            {finding && (
              <p>
                <strong>{classification || 'Associated finding'}</strong>
                <br />
                {finding}
              </p>
            )}
            {record.excerpt && record.excerpt !== record.body && <blockquote>{record.excerpt}</blockquote>}
            <h4>{citation.type === 'feedback' ? 'Original submission' : 'Source content'}</h4>
            <p className={css.body}>{record.body || 'No written content recorded.'}</p>
          </article>
          <dl>
            {Object.entries({
              ...record.metadata,
              Workspace: record.workspaceName,
              'Retrieved for finding': retrievedAt,
              'Source timestamp':
                citation.type === 'feedback' && record.metadata['Submission date'] ? null : record.stamp,
              'Record ID': citation.id,
            })
              .filter(([, v]) => v !== null && v !== undefined)
              .map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)}</dd>
                </div>
              ))}
          </dl>
          <a href={record.original}>Open original record ↗</a>
        </>
      )}
    </dialog>
  )
}
