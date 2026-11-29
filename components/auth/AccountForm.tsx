'use client'

import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import { HeadingText } from '@/components/HeadingText'
import { authLinkErrorMessage } from '@/lib/authError'
import { safeRedirectPath } from '@/lib/safeRedirect'
import { minimumPasswordLength, validNewPassword } from '@/lib/passwordPolicy'

type Mode = 'login' | 'signup' | 'resend' | 'recover' | 'update' | 'link'
const titles: Record<Mode, string> = {
  login: 'Sign in to Replova', signup: 'Create your account', recover: 'Set or reset password',
  resend: 'Resend verification email', update: 'Choose a new password', link: 'Email me a sign-in link',
}

export function AccountForm({ initialMode }: { initialMode: Mode }) {
  const [mode, setMode] = useState(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [cooldown, setCooldown] = useState(false)
  const passwordEntry = ['login', 'signup', 'update'].includes(mode)
  const creatingPassword = mode === 'signup' || mode === 'update'
  const next = () => safeRedirectPath(new URLSearchParams(location.search).get('next'))

  useEffect(() => {
    const controller = new AbortController()
    async function restore() {
      const fragment = new URLSearchParams(location.hash.slice(1))
      const accessToken = fragment.get('access_token')
      const refreshToken = fragment.get('refresh_token')
      const message = authLinkErrorMessage(location.search, location.hash)
      if (message) setError(message)
      if (accessToken || refreshToken || fragment.get('error')) history.replaceState(null, '', location.pathname + location.search)
      if (accessToken && refreshToken) {
        const response = await fetch('/api/auth/session', { method: 'POST', signal: controller.signal,
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accessToken, refreshToken }) })
        if (response.ok) location.replace(fragment.get('type') === 'recovery' ? '/update-password' : next())
        else setError('This link has expired. Request another email.')
      } else if (!message && (initialMode === 'login' || initialMode === 'signup')) {
        const response = await fetch('/api/auth/session', { cache: 'no-store', signal: controller.signal })
        if ((await response.json()).authenticated) location.replace(next())
      }
    }
    void restore().catch(() => undefined)
    return () => controller.abort()
  }, [initialMode])

  useEffect(() => {
    if (!cooldown) return
    const timer = setTimeout(() => setCooldown(false), 60_000)
    return () => clearTimeout(timer)
  }, [cooldown])

  function change(value: Mode) {
    setMode(value); setSent(false); setError(''); setPassword(''); setVisible(false)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (creatingPassword && !validNewPassword(password)) { setError('Use at least 15 characters. Spaces are welcome.'); return }
    setBusy(true); setError('')
    try {
      const url = mode === 'signup' ? '/api/auth/signup' : mode === 'link' ? '/api/auth/magic-link' : '/api/auth/password/' + mode
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, ...(passwordEntry ? { password } : {}), next: next() }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Please try again.')
      setPassword('')
      if (mode === 'login' || mode === 'update') { location.replace(safeRedirectPath(data.next)); return }
      setSent(true); setCooldown(true)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to reach Replova.') }
    finally { setBusy(false) }
  }

  return <main id="main-content" className="signin-shell">
    <Link className="signin-brand" href="/" aria-label="Replova home"><ReplovaLogo height={30} decorative /></Link>
    <section className="signin-card" aria-labelledby="account-title">
      <form onSubmit={submit} className="signin-email-form">
        <h1 id="account-title"><HeadingText display>{sent ? 'Check your email' : titles[mode]}</HeadingText></h1>
        {sent ? <p role="status">{mode === 'recover' ? 'If this address has an account, open the recovery email to choose a password.' : mode === 'link' ? 'Open your sign-in email to continue.' : 'If this address needs verification, open the confirmation email. Once verified, sign in with your password.'}</p> : <>
          {mode !== 'update' && <><label htmlFor="account-email">Email address</label>
            <input id="account-email" type="email" autoComplete="username" required maxLength={320} value={email} onChange={e=>setEmail(e.target.value)} /></>}
          {passwordEntry && <><label htmlFor="account-password">{creatingPassword ? 'New password' : 'Password'}</label>
            <input id="account-password" type={visible ? 'text' : 'password'} autoComplete={creatingPassword ? 'new-password' : 'current-password'}
              required minLength={creatingPassword ? minimumPasswordLength : undefined} value={password} onChange={e=>setPassword(e.target.value)} />
            <button type="button" className="signin-secondary-button" aria-pressed={visible} onClick={()=>setVisible(v=>!v)}>{visible ? 'Hide password' : 'Show password'}</button>
            {creatingPassword && <small>Use at least 15 characters. A passphrase with spaces works.</small>}</>}
          <button className="signin-submit" disabled={busy || (cooldown && ['recover','resend','link'].includes(mode))}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : mode === 'update' ? 'Save password' : mode === 'recover' ? 'Send recovery email' : titles[mode]}
          </button>
        </>}
        {error && <p role="alert" className="signin-error">{error}</p>}
        {mode === 'login' && <button type="button" className="signin-secondary-button" onClick={()=>change('recover')}>Set or reset password</button>}
        {(mode === 'login' || sent) && <button type="button" className="signin-secondary-button" disabled={cooldown} onClick={()=>change(mode === 'recover' ? 'recover' : 'resend')}>{mode === 'recover' ? 'Request another recovery email' : 'Resend verification email'}</button>}
        {mode === 'login' && <button type="button" className="signin-secondary-button" onClick={()=>change('link')}>Use an email sign-in link</button>}
        {mode !== 'login' && <button type="button" className="signin-secondary-button" onClick={()=>change('login')}>Back to sign in</button>}
        {mode === 'login' && <Link href="/onboard">Create an account</Link>}
        {mode === 'signup' && <p>By creating an account you agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.</p>}
      </form>
    </section>
  </main>
}
