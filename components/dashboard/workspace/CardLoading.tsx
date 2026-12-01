'use client'
import { useContext, useEffect, useState } from 'react'
import { ReplovaLoading } from '@/components/brand/ReplovaLoading'
import { WorkspaceNavigation } from '@/components/dashboard/shell/DashboardNavigation'
import styles from './WorkspaceViews.module.css'

export function CardLoading({ id, label }: { id: string; label: string }) {
  const { loadingCard } = useContext(WorkspaceNavigation)
  return loadingCard === id ? <Pending label={label} /> : null
}

function Pending({ label }: { label: string }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 200)
    return () => clearTimeout(timer)
  }, [])
  return visible ? <div className={styles.cardLoading}><ReplovaLoading label={'Loading ' + label} /></div> : null
}
