'use client'
import { useActionState, startTransition } from 'react'
import { saveKnowledge } from './actions'
import styles from './Knowledge.module.css'
export type Entry = {
  source_id: string
  version: number
  title: string
  topic: string
  body: string
  category: string
  status: string
  location_id: string | null
  effective: string
  expires: string | null
}
export function Editor({
  workspace,
  row,
  sites,
  categories,
}: {
  workspace: string
  row?: Entry
  sites: { id: string; name: string }[]
  categories: string[]
}) {
  const [error, action, busy] = useActionState(saveKnowledge, '')
  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault()
        const values = new FormData(e.currentTarget)
        const upload = e.currentTarget.elements.namedItem('file')
        if (upload instanceof HTMLInputElement && !upload.files?.length) values.delete('file')
        startTransition(() => action(values))
      }}
    >
      <input type="hidden" name="workspace" value={workspace} />
      <input type="hidden" name="source" value={row?.source_id ?? ''} />
      <input type="hidden" name="version" value={row?.version ?? 0} />
      <label>
        Source name
        <input name="title" required maxLength={160} defaultValue={row?.title} />
      </label>
      <label>
        Operating topic
        <input
          name="topic"
          required
          minLength={2}
          maxLength={100}
          placeholder="e.g. Service delays"
          defaultValue={row?.topic}
        />
      </label>
      <label>
        Category
        <select aria-label="Category" name="category" defaultValue={row?.category}>
          {categories.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label>
        Applies to
        <select
          aria-label="Applies to"
          name="location"
          defaultValue={row?.location_id ?? ''}
          disabled={!!row}
        >
          <option value="">All locations</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      {row && <input type="hidden" name="location" value={row.location_id ?? ''} />}
      <label className={styles.wide}>
        Operational guidance
        <textarea name="body" rows={7} defaultValue={row?.body} />
      </label>
      <label className={styles.wide}>
        Import text instead
        <input type="file" name="file" accept=".txt,text/plain" />
        <small>UTF-8 .txt, up to 32 KiB. Imported text replaces the text above.</small>
      </label>
      <label>
        Effective from
        <input
          type="date"
          name="effective"
          required
          defaultValue={row?.effective ?? new Date().toISOString().slice(0, 10)}
        />
      </label>
      <label>
        Expires on
        <input type="date" name="expires" defaultValue={row?.expires ?? ''} />
      </label>
      <label>
        Approval status
        <select aria-label="Approval status" name="status" defaultValue="Draft">
          {['Draft', 'Approved', 'Archived'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <p>
        Saving replaces the current version. Only approved, effective guidance is available for new
        recommendations.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className={styles.wide}>
        <button disabled={busy}>{busy ? 'Savingâ€¦' : 'Save version'}</button>
      </div>
    </form>
  )
}
