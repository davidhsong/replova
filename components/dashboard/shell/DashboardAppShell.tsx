'use client'

import type { ReactNode } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { selectedProduct } from '@/lib/dashboardProduct'
import type { Plan } from '@/lib/planLimits'
import WorkspaceFrame from './WorkspaceFrame'

type Props = {
  children: ReactNode
  sidebar: ReactNode
  workspaceId: string
  locationId: string | null
  userId: string
  workspaceName: string
  plan: Plan
}

export default function DashboardAppShell({ children, sidebar, workspaceName, workspaceId, userId, locationId, plan }: Props) {
  const pathname = usePathname()
  const product = selectedProduct(pathname, useSearchParams().get('product'))
  return <WorkspaceFrame sidebar={sidebar} workspaceName={workspaceName} plan={plan} product={product} pathname={pathname}
    workspace={{id: workspaceId, location: locationId}} identity={JSON.stringify([userId, workspaceId, locationId])}>
    {children}
  </WorkspaceFrame>
}
