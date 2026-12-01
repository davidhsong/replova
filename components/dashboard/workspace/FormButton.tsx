'use client'

import type { ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { ReplovaLoading } from '@/components/brand/ReplovaLoading'
import styles from './WorkspaceViews.module.css'

export function FormButton({ children, primary = false, overlay }: {
  children: ReactNode; primary?: boolean; overlay?: string;
}) {
  const { pending } = useFormStatus()
  return <>
    <div className={styles.action}>
      <button type="submit" className={primary ? styles.button + ' ' + styles.primary : styles.button} disabled={pending}>{children}</button>
      {pending && !overlay && <ReplovaLoading delay={200} label="Saving…" />}
    </div>
    {pending && overlay && <div className={styles.stepSaving} data-playbook-saving><ReplovaLoading delay={200} label={overlay} /></div>}
  </>
}
