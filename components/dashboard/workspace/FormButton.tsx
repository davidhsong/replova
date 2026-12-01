'use client'

import type { ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { ReplovaLoading } from '@/components/brand/ReplovaLoading'
import styles from './WorkspaceViews.module.css'

export function FormButton({ children, primary = false, stepOverlay = false }: {
  children: ReactNode; primary?: boolean; stepOverlay?: boolean;
}) {
  const { pending } = useFormStatus()
  return <>
    <div className={styles.action}>
      <button type="submit" className={primary ? styles.button + ' ' + styles.primary : styles.button} disabled={pending}>{children}</button>
      {pending && !stepOverlay && <ReplovaLoading delay={200} label="Saving…" />}
    </div>
    {pending && stepOverlay && <div className={styles.stepSaving}><ReplovaLoading delay={200} label="Saving step…" /></div>}
  </>
}
