import type { Metadata } from 'next'
import { workspaceScope } from '@/lib/workspaceFeedback'
import type { Query } from '@/lib/pilot/feedback'
import { ScopeBar, ViewFilters, styles } from '@/components/dashboard/workspace/ViewParts'

export const metadata: Metadata = { title: 'Ask Replova' }

export default async function AssistantPage({ searchParams }: { searchParams: Promise<Query> }) {
  const scope = await workspaceScope(await searchParams)
  return <div className={styles.view} data-view="assistant">
    <h1 className={styles.srOnly}>Ask Replova</h1>
    <ViewFilters path="/dashboard/assistant" scope={scope}><ScopeBar scope={scope} /></ViewFilters>
  </div>
}
