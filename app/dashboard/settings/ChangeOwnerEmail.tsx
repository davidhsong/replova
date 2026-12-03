'use client'

import { useState, type FormEvent } from 'react'
import styles from './SettingsLayout.module.css'

export function ChangeOwnerEmail() {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function requestChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return
    const form = event.currentTarget
    const values = new FormData(form)
    setError('')
    setSent(false)
    setSending(true)
    try {
      const response = await fetch('/api/auth/email-change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: values.get('email'), password: values.get('password') }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result?.sent) throw new Error(result?.error ?? 'Could not request an email change.')
      setSent(true)
      form.reset()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not request an email change.')
    } finally {
      const password = form.elements.namedItem('password')
      if (password instanceof HTMLInputElement) password.value = ''
      setSending(false)
    }
  }

  return <details className={styles.security}>
    <summary>Change email address</summary>
    <p className={styles.securityHint}>Confirm your password, then open the confirmation links sent to your current and new addresses.</p>
    <form className={styles.editForm} onSubmit={requestChange}>
      <label>New email address<input type="email" name="email" autoComplete="email" maxLength={320} required /></label>
      <label>Current password<input type="password" name="password" autoComplete="current-password" maxLength={1024} required /></label>
      <button type="submit" className="btn btn-primary btn-sm" disabled={sending}>{sending ? 'Sending…' : 'Send confirmation links'}</button>
      {error && <p role="alert">{error}</p>}
    </form>
    {sent && <p className={styles.securityHint} role="status">Check both inboxes. Once both links are confirmed, you can sign in with your new address.</p>}
  </details>
}
