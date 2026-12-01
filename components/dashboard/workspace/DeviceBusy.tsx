'use client'

import { ReplovaLoading } from '@/components/brand/ReplovaLoading'
import styles from './DeviceSetup.module.css'

export function DeviceBusy({ label }: { label:string }) {
  return <div className={styles.busy} data-device-busy><ReplovaLoading label={label} delay={180} /></div>
}
