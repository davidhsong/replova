'use client'

import type { ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { ReplovaLoading } from '@/components/brand/ReplovaLoading'
import styles from './WorkspaceViews.module.css'

export function FormButton({ children }: { children: ReactNode }) {
  const { pending } = useFormStatus()
  return <span className={styles.action}>
    <button type="submit" className={styles.button} disabled={pending}>{children}</button>
    {pending && <ReplovaLoading delay={200} label="Saving…" />}
  </span>
}
