'use client'

import type { ReactNode } from 'react'
import WorkspaceFrame from '@/components/dashboard/shell/WorkspaceFrame'
import { WorkspaceNavigation } from '@/components/dashboard/shell/DashboardNavigation'

export function OverviewDemoShell({ sidebar, children }: { sidebar:ReactNode; children:ReactNode }) {
  return <WorkspaceNavigation.Provider value={{
    active:'/dashboard', scope:'', preview:true, overviewOnly:true, filterPending:false,
    navigate:()=>document.querySelector('[data-part=center]')?.scrollTo({top:0,behavior:'instant'}),
    filter:()=>{},
  }}>
    <WorkspaceFrame sidebar={sidebar} workspaceName="Sample workspace" breadcrumbLocation="All locations"
      product="Dot" pathname="/dashboard" primary overviewDemo>
      {children}
    </WorkspaceFrame>
  </WorkspaceNavigation.Provider>
}
