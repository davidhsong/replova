'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { LoadingRegion } from '@/components/brand/ReplovaLoading'

export default function ConfirmSignup() {
  const started = useRef(false)
  const credential = useRef<{ token_hash?: string | null; code?: string | null }>({})
  const [failure, setFailure] = useState<'invalid' | 'retry' | null>(null)

  async function confirm() {
    setFailure(null)
    try {
      const response = await fetch('/api/auth/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credential.current),
      })
      if (!response.ok) {
        setFailure(response.status >= 500 ? 'retry' : 'invalid')
        return
      }
      window.location.replace('/dashboard')
    } catch {
      setFailure('retry')
    }
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    const url = new URL(window.location.href)
    const fragment = new URLSearchParams(url.hash.slice(1))
    credential.current = {
      token_hash: fragment.get('type') === 'signup' ? fragment.get('token_hash')
        : url.searchParams.get('type') === 'signup' ? url.searchParams.get('token_hash') : null,
      code: url.searchParams.get('code'),
    }
    window.history.replaceState(window.history.state, '', '/auth/confirm')
    void confirm()
  }, [])

  if (!failure) return <main id="main-content"><LoadingRegion viewport label="Confirming your email…" /></main>
  return <main id="main-content" className="pilot">
    <h1>Confirm your email</h1>
    {failure === 'retry' ? <>
      <p>Verification is temporarily unavailable.</p>
      <button type="button" onClick={confirm}>Try again</button>
    </> : <>
      <p>This link is expired, invalid, or has already been used.</p>
      <Link href="/signin?purpose=verify">Request a new confirmation email</Link>
    </>}
  </main>
}
