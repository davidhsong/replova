import { Suspense } from 'react'
import type { Metadata } from 'next'
import { DashboardSidebarContent } from '@/app/dashboard/DashboardSidebar'
import { OverviewView } from '@/components/dashboard/workspace/WorkspaceOverview'
import { OverviewDemoShell } from './OverviewDemoShell'
import '@/app/dashboard/dashboard-typography.css'

export const metadata: Metadata = {
  title:'Overview demo',
  robots:{index:false,follow:false},
}

const current = [[12,3,1],[9,2,2],[15,3,2],[10,4,2],[16,2,1],[13,3,1],[10,3,2]]
const previous = [[9,3,3],[8,4,3],[10,4,2],[9,3,2],[12,3,2],[10,2,2],[9,4,2]]
const days = [...previous,...current].map(([high,mid,low],index)=>({
  day:'2026-11-'+String(9+index).padStart(2,'0'),
  high,mid,low,n:high+mid+low,points:high*4.8+mid*3+low*1.5,
}))
const topics = [
  {key:'quality',name:'Quality',praise:24,concern:3,prior:6},
  {key:'communication',name:'Communication',praise:17,concern:9,prior:15},
  {key:'wait-times',name:'Wait times',praise:4,concern:16,prior:9},
  {key:'support',name:'Customer support',praise:12,concern:4,prior:4},
]

export default function OverviewDemoFramePage() {
  return <div className="dashboard-typography">
    <Suspense>
      <OverviewDemoShell sidebar={<DashboardSidebarContent overviewOnly pathname="/dashboard" product="Dot" restaurantName="Sample workspace" plan="growth"
        displayName="Sample workspace" initials="SW" userEmail="sample@example.com" locations={[]} activeLocationId={null} locationLimit={5} />}>
        <OverviewView preview scope={{location:undefined,locations:[],q:{},query:{location:'all',range:'7',start:undefined,end:undefined},start:'2026-11-16',end:'2026-11-22',days:7}}
          summary={{days,topics,urgent:[{id:'sample-urgent',day:'2026-11-20'}]}}
          example={{id:'sample-comment',comment:'I waited longer than expected and couldn’t tell when someone would be available.'}} />
      </OverviewDemoShell>
    </Suspense>
  </div>
}
