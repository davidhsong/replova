'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { stageDeviceTransfer } from '@/app/dashboard/devices/setup-actions'
import { deviceSetupPath } from '@/lib/deviceSetupModel'
import { ReplovaLoading } from '@/components/brand/ReplovaLoading'
import styles from '@/components/dashboard/workspace/DeviceSetup.module.css'

export function DeviceTransfer() {
  const started = useRef(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (started.current) return
    started.current = true
    const params = new URLSearchParams(window.location.hash.slice(1))
    const kind = params.has('handoff') ? 'handoff' : 'claim'
    const token = params.get(kind)
    window.history.replaceState(null, '', window.location.pathname)
    if (!token) {
      queueMicrotask(() => setError('This setup link is missing its code. Open the original link again.'))
      return
    }
    stageDeviceTransfer(kind, token).then(result => {
      if ('error' in result && result.error) setError(result.error)
      else window.location.replace(deviceSetupPath + '?setup=transfer')
    }, () => setError('Could not open this setup link. Try opening it again.'))
  }, [])
  return <main className={styles.phone}><div className={styles.phoneCard}>
    {error ? <><h1>Couldn’t open device setup</h1><p role="alert">{error}</p><Link className={styles.primary} href={deviceSetupPath}>Live Devices</Link></>
      : <ReplovaLoading label="Opening device setup…" delay={200} />}
  </div></main>
}
