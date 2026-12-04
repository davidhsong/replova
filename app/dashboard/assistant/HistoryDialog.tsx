'use client'

import { useEffect, useRef, useState } from 'react'
import { editConversation, listConversations } from './actions'
import type { Conversation } from '@/lib/assistantTypes'
import styles from './Workspace.module.css'

export function HistoryDialog({
  onClose,
  onOpen,
  onEdit,
}: {
  onClose: () => void
  onOpen: (id: string) => Promise<void>
  onEdit: (id: string, change: Partial<Conversation> | null) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [search, setSearch] = useState('')
  const [items, setItems] = useState<Conversation[]>([])
  const [revision, refresh] = useState(0)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [editingList, setEditingList] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState('')
  const [name, setName] = useState('')
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    let current = true
    const timer = setTimeout(() => {
      setBusy(true)
      setError('')
      listConversations(search)
        .then((rows) => {
          if (current) {
            setItems(rows)
            setMore(rows.length === 30)
          }
        })
        .catch(() => {
          if (current) setError('Could not load conversations.')
        })
        .finally(() => {
          if (current) setBusy(false)
        })
    }, 120)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [search, revision])
  async function change(item: Conversation, action: 'pin' | 'unpin' | 'archive' | 'rename') {
    setBusy(true)
    setEditingList(true)
    setError('')
    try {
      await editConversation(item.id, action, name)
      onEdit(
        item.id,
        action === 'archive'
          ? null
          : action === 'rename'
            ? { title: name.trim() }
            : { pinned: action === 'pin' },
      )
      setEditing('')
      const rows = await listConversations(search)
      setItems(rows)
      setMore(rows.length === 30)
    } catch {
      setError('Could not update the conversation.')
    } finally {
      setEditingList(false)
      setBusy(false)
    }
  }
  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="history-title" onClose={onClose}>
      <header>
        <h2 id="history-title">Conversation history</h2>
        <button aria-label="Close history" onClick={() => dialog.current?.close()}>
          ×
        </button>
      </header>
      <input
        type="search"
        aria-label="Search conversation titles"
        placeholder="Search titles…"
        value={search}
        disabled={editingList}
        onChange={(e) => {
          setBusy(true)
          setSearch(e.target.value)
        }}
      />
      <div className={styles.historyList} aria-busy={busy}>
        {items.map((t) => (
          <article key={t.id}>
            {editing === t.id ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void change(t, 'rename')
                }}
              >
                <input
                  aria-label="Conversation title"
                  value={name}
                  maxLength={100}
                  onChange={(e) => setName(e.target.value)}
                />
                <button disabled={!name.trim() || busy}>Save</button>
                <button type="button" onClick={() => setEditing('')}>
                  Cancel
                </button>
              </form>
            ) : (
              <>
                <button
                  className={styles.historyTitle}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    try {
                      await onOpen(t.id)
                      dialog.current?.close()
                    } catch {
                      setError('Could not reopen this conversation.')
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  {t.title}
                </button>
                <small>
                  {t.pinned ? 'Pinned · ' : ''}
                  {t.start_day} – {t.end_day}
                </small>
                <div className={styles.row}>
                  <button
                    disabled={busy}
                    onClick={() => {
                      setEditing(t.id)
                      setName(t.title)
                    }}
                  >
                    Rename
                  </button>
                  <button disabled={busy} onClick={() => void change(t, t.pinned ? 'unpin' : 'pin')}>
                    {t.pinned ? 'Unpin' : 'Pin'}
                  </button>
                  <button disabled={busy} onClick={() => void change(t, 'archive')}>
                    Archive
                  </button>
                </div>
              </>
            )}
          </article>
        ))}
        {!items.length && !busy && !error && (
          <p>{search ? 'No matching conversations.' : 'Your conversations will appear here.'}</p>
        )}
        {more && (
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setEditingList(true)
              try {
                const rows = await listConversations(search, items.length)
                setItems([...items, ...rows])
                setMore(rows.length === 30)
              } catch {
                setError('Could not load more conversations.')
              } finally {
                setEditingList(false)
                setBusy(false)
              }
            }}
          >
            Load more
          </button>
        )}
      </div>
      {error && (
        <p role="alert">
          {error} <button onClick={() => refresh((n) => n + 1)}>Retry</button>
        </p>
      )}
    </dialog>
  )
}
