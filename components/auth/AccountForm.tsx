'use client'

import Link from 'next/link'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from 'react'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import { LoadingRegion } from '@/components/brand/ReplovaLoading'
import { HeadingText } from '@/components/HeadingText'
import { authLinkErrorMessage } from '@/lib/authError'
import { authHref, authScreens, type AuthScreen } from '@/lib/authScreens'
import { safeRedirectPath } from '@/lib/safeRedirect'
import { validNewPassword } from '@/lib/passwordPolicy'
import { NewPasswordFields, PasswordField } from './PasswordFields'
import styles from './Auth.module.css'

function goToAccountPage(path: string) {
  if (window.frameElement?.classList.contains('public-content-frame')) location.replace(path)
  else location.assign(path)
}

type Mail = 'verify' | 'recover' | 'link'
type MailState = { email: string; until: number }
const mailTypes: Partial<Record<AuthScreen, Mail>> = {
  signup: 'verify',
  verify: 'verify',
  forgot: 'recover',
  recoverySent: 'recover',
  link: 'link',
  linkSent: 'link',
}
const mailActions = {
  verify: '/api/auth/password/resend',
  recover: '/api/auth/password/recover',
  link: '/api/auth/magic-link',
}
const confirmation: Record<Mail, AuthScreen> = {
  verify: 'verify',
  recover: 'recoverySent',
  link: 'linkSent',
}
const labels: Partial<Record<AuthScreen, string>> = {
  signup: 'Create account',
  login: 'Sign in',
  verify: 'Resend verification email',
  forgot: 'Send reset link',
  link: 'Send sign-in link',
  recoverySent: 'Resend reset link',
  linkSent: 'Resend sign-in link',
  reset: 'Reset password',
  change: 'Save password',
}
const descriptions: Partial<Record<AuthScreen, string>> = {
  verify:
    'Open your confirmation email and follow the link to verify your address.',
  forgot:
    'We’ll email a link to reset your password. If you previously signed in by email link, you can set your first password here.',
  link: 'We’ll email you a link to sign in to your existing account.',
  recoverySent:
    'Reset emails go to the address you registered on this site. Check the spelling below and your spam folder before resending.',
  linkSent: 'Open your sign-in email to access your account.',
  needsReset: 'Request a fresh reset link to choose a password.',
  updated: 'You can now use your new password to sign in.',
  expired:
    'This email link has expired or has already been used. Open the newest email or request a fresh link.',
}
function remember(type: Mail, state: MailState) {
  try {
    sessionStorage.setItem('replova.mail.' + type, JSON.stringify(state))
  } catch {
    /* Provider limits still apply. */
  }
}
function remembered(type: Mail): MailState | null {
  try {
    return JSON.parse(sessionStorage.getItem('replova.mail.' + type) || 'null')
  } catch {
    return null
  }
}

function subscribeMail(listener: () => void) {
  window.addEventListener('storage', listener)
  return () => window.removeEventListener('storage', listener)
}

export function AccountForm({
  mode,
  next = '/dashboard',
  purpose,
  recoverySite,
  embedded = false,
  linkEntry = false,
}: {
  mode: AuthScreen
  next?: string
  purpose?: string
  recoverySite?: 'live' | 'staging'
  embedded?: boolean
  linkEntry?: boolean
}) {
  const [draftEmail, setEmail] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [confirmationValue, setConfirmation] = useState('')
  const [current, setCurrent] = useState('')
  const [nonce, setNonce] = useState('')
  const [challenge, setChallenge] = useState<'' | 'current' | 'nonce'>('')
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const restored = useRef('')
  const linkTokens = useRef<{ accessToken:string; refreshToken:string; recovery:boolean } | null>(null)
  const [sessionCheck, setSessionCheck] = useState<'checking' | 'anonymous' | 'retry'>(mode === 'login' ? 'checking' : 'anonymous')
  const [checkAttempt, setCheckAttempt] = useState(0)
  const [error, setError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [notice, setNotice] = useState('')
  const [localMail, setMailState] = useState<MailState | null>(null)
  const type = mailTypes[mode]
  const sent =
    mode === 'recoverySent' || mode === 'linkSent' || mode === 'verify'
  const storedMail = useSyncExternalStore(
    subscribeMail,
    () => (type ? JSON.stringify(remembered(type)) : 'null'),
    () => 'null',
  )
  const mailState = useMemo<MailState | null>(
    () => localMail ?? JSON.parse(storedMail),
    [localMail, storedMail],
  )
  const email = draftEmail ?? (sent ? (mailState?.email ?? '') : '')
  const choosing = mode === 'signup' || mode === 'reset' || mode === 'change'
  const emailEntry = !!type || mode === 'login'
  const form = !!labels[mode]
  const usePanelAction = !embedded && ['signup', 'login', 'forgot', 'link'].includes(mode)
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const cooling =
    mode !== 'signup' &&
    mailState?.email === email.trim().toLowerCase() &&
    mailState.until > 0
  const reason =
    emailEntry && !validEmail
      ? 'Enter a valid email address.'
      : choosing && !validNewPassword(password)
        ? 'Enter your new password.'
        : choosing && password !== confirmationValue
          ? 'Confirm your new password to continue.'
          : challenge === 'current' && !current
            ? 'Enter your current password.'
            : challenge === 'nonce' && !nonce.trim()
              ? 'Enter the verification code from your email.'
              : cooling
                ? 'Please wait a minute before requesting another email.'
                : ''
  function href(screen: AuthScreen) {
    return authHref(screen, next)
  }
  useEffect(() => {
    if (!mailState?.until) return
    const timer = setTimeout(
      () => setMailState({ ...mailState, until: 0 }),
      Math.max(0, mailState.until - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [mailState])
  useEffect(() => {
    const check = JSON.stringify([mode,next,checkAttempt])
    if (restored.current === check) return
    restored.current = check
    async function restore() {
      const fragment = new URLSearchParams(location.hash.slice(1))
      const accessToken = fragment.get('access_token'),
        refreshToken = fragment.get('refresh_token')
      const message = authLinkErrorMessage(location.search, location.hash)
      if (accessToken && refreshToken) linkTokens.current = { accessToken, refreshToken, recovery: fragment.get('type') === 'recovery' }
      if (accessToken || refreshToken || fragment.has('error'))
        history.replaceState(
          history.state,
          '',
          location.pathname + location.search,
        )
      const incoming = linkTokens.current
      if (incoming) {
        const result = await fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accessToken:incoming.accessToken, refreshToken:incoming.refreshToken, recovery:incoming.recovery }),
        })
        if (result.status >= 500) throw new Error('Session verification unavailable')
        linkTokens.current = null
        if (result.ok) location.replace(incoming.recovery ? '/update-password' : next)
        else location.replace(authHref('expired', next))
      } else if (message && mode !== 'expired') {
        location.replace(authHref('expired', next))
      } else if (!message && (mode === 'login' || mode === 'signup')) {
        const result = await fetch('/api/auth/session', { cache: 'no-store' })
        if (!result.ok) throw new Error('Session verification unavailable')
        if ((await result.json()).authenticated) {
          location.replace(next)
        } else if (linkEntry) {
          location.replace(authHref('expired', next))
        } else {
          setSessionCheck('anonymous')
        }
      }
    }
    void restore().catch(() => {
      if (mode === 'login') setSessionCheck('retry')
      else setError('Unable to check your session. Please refresh and try again.')
    })
  }, [checkAttempt, linkEntry, mode, next])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked.current || !event.currentTarget.reportValidity()) return
    if (reason) {
      setError(reason)
      return
    }
    locked.current = true
    setBusy(true)
    setError('')
    setPasswordError('')
    setNotice('')
    let navigating = false
    try {
      const url =
        mode === 'signup'
          ? '/api/auth/signup'
          : mode === 'login'
            ? '/api/auth/password/login'
            : choosing
              ? '/api/auth/password/update'
              : mailActions[type!]
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(emailEntry ? { email: email.trim() } : {}),
          ...(choosing || mode === 'login' ? { password } : {}),
          ...(choosing ? { confirmation: confirmationValue } : {}),
          ...(challenge === 'current' ? { currentPassword: current } : {}),
          ...(challenge === 'nonce' ? { nonce: nonce.trim() } : {}),
          next,
        }),
      })
      const data = await response.json()
      if (!response.ok) {
        if (mode === 'login' && data.code === 'email_not_confirmed') {
          const address = email.trim().toLowerCase()
          const old = remembered('verify')
          remember(
            'verify',
            old?.email === address ? old : { email: address, until: 0 },
          )
          navigating = true
          goToAccountPage(href('verify'))
          return
        }
        if (choosing && data.challenge) {
          setChallenge(data.challenge)
          setError(data.error)
          return
        }
        if (choosing && data.field === 'password') {
          setPasswordError(data.error)
          return
        }
        if (choosing && mode !== 'signup' && response.status === 401) {
          navigating = true
          location.replace('/signin/expired?purpose=recover')
          return
        }
        if (response.status === 429 && type) {
          const state = {
            email: email.trim().toLowerCase(),
            until: Date.now() + 60000,
          }
          remember(type, state)
          setMailState(state)
        }
        throw new Error(data.error || 'Please try again.')
      }
      if (mode === 'login') {
        navigating = true
        location.replace(safeRedirectPath(data.next))
        return
      }
      if (mode === 'change' && embedded) {
        setPassword('')
        setConfirmation('')
        setCurrent('')
        setNonce('')
        setChallenge('')
        setNotice('Password updated.')
        return
      }
      if (mode === 'reset' || mode === 'change') {
        navigating = true
        location.replace(href('updated'))
        return
      }
      if (type) {
        const state = {
          email: email.trim().toLowerCase(),
          until: Date.now() + 60000,
        }
        remember(type, state)
        setMailState(state)
        if (mode !== confirmation[type]) {
          navigating = true
          goToAccountPage(href(confirmation[type]))
        } else setNotice('Email requested. Check your inbox.')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to reach Replova.')
    } finally {
      if (!navigating) {
        setBusy(false)
        locked.current = false
      }
    }
  }
  const retry: AuthScreen =
    purpose === 'recover' || next.startsWith('/update-password')
      ? 'forgot'
      : purpose === 'verify'
        ? 'verify'
        : 'link'
  if (mode === 'login' && sessionCheck === 'checking')
    return <LoadingRegion viewport label="Checking your session…" />
  if (mode === 'login' && sessionCheck === 'retry')
    return <main className={styles.shell}><section className={styles.card}>
      <h1>Unable to check your session</h1>
      <p>Try again to continue.</p>
      <button type="button" className={styles.primary} onClick={() => {
        setSessionCheck('checking')
        setCheckAttempt(attempt => attempt + 1)
      }}>Try again</button>
    </section></main>
  const emailLinkScreen = mode === 'link' || mode === 'linkSent'
  const Root = embedded ? 'div' : 'main'
  return (
    <Root className={embedded ? styles.embedded : [styles.shell, usePanelAction || mode === 'linkSent' ? styles.panelActionShell : '', emailLinkScreen ? styles.emailShell : ''].filter(Boolean).join(' ')} id={embedded ? undefined : "main-content"} data-auth-mode={mode}>
      <section className={embedded ? undefined : styles.card} aria-labelledby={embedded ? undefined : "account-title"}>
        {!embedded && <>
        <Link href="/" className={styles.brand} aria-label="Replova home">
          <ReplovaLogo height={25} surface={mode === 'link' || mode === 'linkSent' ? 'dark' : 'light'} decorative eager />
        </Link>
        <h1 id="account-title">
          {mode === 'link' ? <>Sign in <em>by email</em></> : mode === 'linkSent'
            ? <>Check your <em>sign-in email</em></> : <HeadingText display>{authScreens[mode][0]}</HeadingText>}
        </h1>
        {descriptions[mode] && (
          <div className={styles.content}>
            <p>{descriptions[mode]}</p>
          </div>
        )}
        </>}
        {form && (
          <form onSubmit={submit}>
            {emailEntry && (
              <div className={styles.field}>
                <label htmlFor="account-email">Email address</label>
                <input
                  id="account-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  maxLength={320}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            )}
            {mode === 'login' && (
              <PasswordField
                id="password"
                label="Password"
                value={password}
                onChange={setPassword}
                autoComplete="current-password"
                aside={<Link href={href('forgot')}>Forgot password?</Link>}
              />
            )}
            {challenge === 'current' && (
              <PasswordField
                id="current-password"
                label="Current password"
                value={current}
                onChange={setCurrent}
                autoComplete="current-password"
              />
            )}
            {choosing && (
              <NewPasswordFields
                signup={mode === 'signup'}
                password={password}
                confirmation={confirmationValue}
                setPassword={(v) => {
                  setPassword(v)
                  setPasswordError('')
                }}
                setConfirmation={setConfirmation}
                error={passwordError}
              />
            )}
            {challenge === 'nonce' && (
              <div className={styles.field}>
                <label htmlFor="nonce">Verification code</label>
                <input
                  id="nonce"
                  autoComplete="one-time-code"
                  required
                  value={nonce}
                  onChange={(e) => setNonce(e.target.value)}
                />
              </div>
            )}
            {error && (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            )}
            {notice && <p role="status">{notice}</p>}
            {mode === 'linkSent' && <Link href={href('login')}>Back to sign in</Link>}
            <div className={mode === 'linkSent' ? styles.resendAction : undefined}>
              {mode === 'linkSent' && cooling && reason && <p className={styles.hint}>{reason}</p>}
              <button
                className={mode === 'linkSent' || mode === 'link' ? 'demo-button capsule-action ' + styles.emailButton : usePanelAction ? 'demo-button capsule-action' : styles.primary}
                disabled={busy || (choosing ? !!reason : !!cooling)}
              >
                {busy ? 'Please wait…' : labels[mode]}
              </button>
              {mode !== 'linkSent' && (choosing || cooling) && reason && (
                <p className={styles.hint}>{reason}</p>
              )}
            </div>
          </form>
        )}
        {!embedded && mode !== 'linkSent' && <div className={styles.footer}>
          {mode === 'login' ? (
            <p>
              New to Replova?{' '}
              <Link href={href('signup')}>Create an account</Link>
            </p>
          ) : mode === 'signup' ? (
            <>
              <p>
                Already have an account?{' '}
                <Link href={href('login')}>Sign in</Link>
              </p>
              <p className={styles.fine}>
                By creating an account you agree to the{' '}
                <Link href="/terms">Terms</Link> and{' '}
                <Link href="/privacy">Privacy Policy</Link>.
              </p>
            </>
          ) : mode === 'updated' ? (
            <Link href={next}>Continue to dashboard</Link>
          ) : (
            <>
              {recoverySite === 'live' && (
                <p>
                  Have a staging workspace?{' '}
                  <a
                    href="https://replova-staging.vercel.app/signin/forgot-password"
                    referrerPolicy="no-referrer"
                  >
                    Reset your password on staging
                  </a>
                </p>
              )}
              {recoverySite === 'staging' && (
                <p>
                  Have a live workspace?{' '}
                  <a
                    href="https://www.replova.app/signin/forgot-password"
                    referrerPolicy="no-referrer"
                  >
                    Reset your password on the live site
                  </a>
                </p>
              )}
              {mode === 'recoverySent' && (
                <p>
                  New to this site?{' '}
                  <Link href={href('signup')}>Create an account</Link>
                </p>
              )}
              {mode === 'forgot' && (
                <Link href={href('link')}>Sign in by email instead</Link>
              )}
              {(mode === 'expired' || mode === 'needsReset') && (
                <Link
                  href={authHref(
                    mode === 'needsReset' ? 'forgot' : retry,
                    next.startsWith('/update-password') ? '/dashboard' : next,
                  )}
                >
                  {mode === 'needsReset' || retry === 'forgot'
                    ? 'Request a reset link'
                    : retry === 'verify'
                      ? 'Request a verification email'
                      : 'Request a sign-in link'}
                </Link>
              )}
              <Link
                href={authHref(
                  'login',
                  next.startsWith('/update-password') ? '/dashboard' : next,
                )}
              >
                Back to sign in
              </Link>
            </>
          )}
        </div>}
      </section>
    </Root>
  )
}
