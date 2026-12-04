import type { Query } from '@/lib/pilot/feedback'
import { WorkspaceThemes } from '@/components/dashboard/workspace/WorkspaceThemes'
import { RecurringIssues } from '@/components/dashboard/workspace/RecurringIssues'

export default async function Themes({ searchParams }: { searchParams: Promise<Query> }) {
  const query=await searchParams
  if(!query.pattern && (query.view==='themes'||query.theme||query.polarity))return <WorkspaceThemes query={query}/>
  return <RecurringIssues query={query}/>
}
