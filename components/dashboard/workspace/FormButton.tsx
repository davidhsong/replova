'use client'

import type { ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { ReplovaLoading } from '@/components/brand/ReplovaLoading'
import styles from './WorkspaceViews.module.css'

export function FormButton({ children, primary = false }: { children: ReactNode; primary?: boolean }) {
  const { pending } = useFormStatus()
  return <div className={styles.action}>
    <button type="submit" className={primary ? styles.button + ' ' + styles.primary : styles.button} disabled={pending}>{children}</button>
    {pending && <ReplovaLoading delay={200} label="Saving…" />}
  </div>
}
