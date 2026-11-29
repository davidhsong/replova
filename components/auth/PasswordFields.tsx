'use client'
import { useRef, useState, type ReactNode } from 'react'
import { minimumPasswordLength, passwordStrength } from '@/lib/passwordPolicy'
import styles from './Auth.module.css'

export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  aside,
  description,
  invalid,
  onBlur,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: 'current-password' | 'new-password'
  aside?: ReactNode
  description?: string
  invalid?: boolean
  onBlur?: () => void
}) {
  const [visible, setVisible] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  function toggle() {
    const el = input.current
    if (!el) return
    const start = el.selectionStart,
      end = el.selectionEnd,
      direction = el.selectionDirection
    setVisible(!visible)
    requestAnimationFrame(() => {
      if (start !== null && end !== null) el.setSelectionRange(start, end, direction ?? undefined)
    })
  }
  return (
    <div className={styles.field}>
      <div className={styles.labelRow}>
        <label htmlFor={id}>{label}</label>
        {aside}
      </div>
      <div className={styles.secret}>
        <input
          ref={input}
          name={id}
          id={id}
          required
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-describedby={description}
          aria-invalid={invalid || undefined}
          onBlur={onBlur}
        />
        <button
          type="button"
          aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}
          aria-pressed={visible}
          onMouseDown={(e) => e.preventDefault()}
          onClick={toggle}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            aria-hidden="true"
          >
            <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
            <circle cx="12" cy="12" r="2.6" />
            {visible && <path d="m3 3 18 18" />}
          </svg>
        </button>
      </div>
    </div>
  )
}

export function NewPasswordFields({
  signup,
  password,
  confirmation,
  setPassword,
  setConfirmation,
  error,
}: {
  signup: boolean
  password: string
  confirmation: string
  setPassword: (s: string) => void
  setConfirmation: (s: string) => void
  error: string
}) {
  const [used, setUsed] = useState(false)
  const mismatch = used && password !== confirmation
  const { score, variety } = passwordStrength(password)
  const strength = ['', 'Weak', 'Fair', 'Good', 'Strong'][score]
  return (
    <>
      <div>
        <PasswordField
          id="new-password"
          label={signup ? 'Password' : 'New password'}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          description="password-policy strength-label password-error"
          invalid={!!error}
        />
        <p id="password-policy" className={styles.hint}>
          At least {minimumPasswordLength} characters. Spaces are welcome.
        </p>
        <div className={styles.meter} data-score={score} aria-hidden="true">
          {[1, 2, 3, 4].map((n) => (
            <i key={n} data-filled={n <= score} />
          ))}
        </div>
        <small aria-live="polite" id="strength-label">
          {strength && 'Password strength: ' + strength}
        </small>
        {password && (
          <p className={styles.variety}>
            Optional variety:{' '}
            {['lowercase', 'uppercase', 'numbers', 'symbols'].map((label, i) => (
              <span key={label} data-present={variety[i]}>
                {i > 0 ? ' · ' : ''}
                {variety[i] ? '✓ ' : ''}
                {label}
              </span>
            ))}
          </p>
        )}
        <span id="password-error" className={styles.error} role="alert">
          {error}
        </span>
      </div>
      <div>
        <PasswordField
          id="confirm-password"
          label={signup ? 'Confirm password' : 'Confirm new password'}
          autoComplete="new-password"
          value={confirmation}
          onChange={(s) => {
            setUsed(true)
            setConfirmation(s)
          }}
          onBlur={() => setUsed(true)}
          invalid={mismatch}
          description="match-message"
        />
        <span role="status" id="match-message" className={styles.error}>
          {mismatch ? 'Passwords don’t match' : ''}
        </span>
      </div>
    </>
  )
}
