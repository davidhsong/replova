'use client'

import { startTransition, useOptimistic, useRef, useState, useTransition, type ReactNode } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { selectedProduct } from '@/lib/dashboardProduct'
import type { Plan } from '@/lib/planLimits'
import WorkspaceFrame from './WorkspaceFrame'
import { usesWorkspaceShell, WorkspaceNavigation } from './DashboardNavigation'
import { isPlaybookPage, playbookTab } from './PlaybookNavigation'

type Props = {
  children: ReactNode
  sidebar: ReactNode
  workspaceId: string
  locationNames: Record<string, string>
  locationId: string | null
  userId: string
  workspaceName: string
  plan: Plan
}

export default function DashboardAppShell({ children, sidebar, workspaceName, workspaceId, userId, locationId, locationNames, plan }: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const search = useSearchParams()
  const primary = usesWorkspaceShell(pathname)
  const product = selectedProduct(primary ? '/dashboard' : pathname, search.get('product'))
  const [active, setDestination] = useOptimistic(pathname)
  const source = useRef<Animation | null>(null)
  const [filterPending, startFilter] = useTransition()
  const [card, setCard] = useState<string>()
  function filter(url: string, target?: string) {
    const destination = new URL(url, window.location.origin)
    const query = new URLSearchParams(search)
    query.sort()
    destination.searchParams.sort()
    if (pathname === destination.pathname && query.toString() === destination.searchParams.toString()) return
    setCard(target)
    startFilter(() => router.push(url, { scroll: false }))
  }
  const scope = new URLSearchParams()
  for (const key of ['location', 'range', 'start', 'end', 'product']) {
    const value = search.get(key)
    if (value) scope.set(key, value)
  }
  function navigate(url: string) {
    const next = url.split('?')[0]
    startTransition(() => {
      setDestination(next)
      router.push(url)
    })
    // Start immediately, before the App Router fetch has completed.
    source.current?.cancel()
    if (pathname === next || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const panel = document.querySelector('[data-dashboard-panel]')
    source.current = panel?.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 125, fill: 'forwards', easing: 'cubic-bezier(.4,0,.65,1)',
    }) ?? null
  }
  const requestedLocation = search.get('location')
  const breadcrumb = (requestedLocation === 'all' ? undefined : locationNames[requestedLocation ?? locationId ?? '']) ?? 'All locations'
  const filters = primary ? Object.fromEntries([...scope].filter(([key]) => key !== 'product')) : undefined
  const employee = pathname === '/dashboard/team' ? search.get('member') : pathname === '/dashboard/feedback' ? search.get('employee') : null
  if (employee && filters) filters.employee=employee
  const workspace = { id: workspaceId, location: locationId, filters: filters && Object.keys(filters).length ? filters : undefined }
  return <WorkspaceNavigation.Provider value={{ active, scope: scope.size ? '?' + scope : '', navigate, filter, filterPending,
    sectionLabel:isPlaybookPage(active) ? playbookTab(active, active === pathname ? search : new URLSearchParams()) : undefined,
    loadingCard:filterPending ? card : undefined }}>
    <WorkspaceFrame sidebar={sidebar} workspaceName={workspaceName} breadcrumbLocation={breadcrumb} plan={plan} product={product} pathname={pathname}
      activePath={active} primary filterPending={filterPending && !card} workspace={workspace} identity={JSON.stringify([userId, workspaceId, locationId, workspace.filters])}>
      {children}
    </WorkspaceFrame>
  </WorkspaceNavigation.Provider>
}
