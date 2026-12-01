'use client'

import { useContext } from 'react'
import { usePathname } from 'next/navigation'
import { LoadingRegion } from '@/components/brand/ReplovaLoading'
import { dashboardPageLabel, WorkspaceNavigation } from '@/components/dashboard/shell/DashboardNavigation'

export default function Loading() {
  const pathname = usePathname()
  const { active, filterPending } = useContext(WorkspaceNavigation)
  if (filterPending || (active && active !== pathname)) return null
  return <LoadingRegion label={`Loading ${dashboardPageLabel(active || pathname)}`} delay={200} />
}
