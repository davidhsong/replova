'use client'

import { useEffect, useState } from 'react'

const numberFormat = new Intl.NumberFormat('en-US')

export function LiveAccountCount() {
  const [count, setCount] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let timer: number | undefined

    async function refresh() {
      try {
        if (document.visibilityState === 'visible') {
          const response = await fetch('/api/public/account-count', {
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
          })
          if (!response.ok) return
          const { count } = await response.json()
          if (Number.isSafeInteger(count) && count >= 0) setCount(count)
        }
      } catch {
        // Keep the last successful count during a temporary connection failure.
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(refresh, 30_000)
      }
    }

    void refresh()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [])

  return <div className="home-account-count">
    {count !== null && <>
      <span className="home-account-count-dot" aria-hidden="true" />
      <span><strong>{numberFormat.format(count)}</strong> Replova {count === 1 ? 'account' : 'accounts'}</span>
    </>}
  </div>
}
