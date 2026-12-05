import { isUuid } from '@/lib/playbook'
import type { Metadata } from 'next'
import { workspaceScope } from '@/lib/workspaceFeedback'
import type { Query } from '@/lib/pilot/feedback'
import { ScopeBar, ViewFilters, styles } from '@/components/dashboard/workspace/ViewParts'
import { getPlanLimits } from '@/lib/planLimits'
import { isAssistantRange } from '@/lib/assistantTypes'
import { openConversation } from './actions'
import { ConversationWorkspace } from './ConversationWorkspace'

export const metadata: Metadata = { title: 'Ask Replova' }

export default async function AssistantPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams
  const scope = await workspaceScope(query)
  if (!getPlanLimits(scope.account.plan).sentiment)
    return (
      <div className={styles.view} data-view="assistant">
        <h1 className={styles.srOnly}>Ask Replova</h1>
        <ViewFilters path="/dashboard/assistant" scope={scope}>
          <ScopeBar scope={scope} />
        </ViewFilters>
      </div>
    )
  const initial = query.conversation ? await openConversation(query.conversation).catch(() => null) : null
  return (
    <ConversationWorkspace
      key={scope.workspace.id}
      initial={initial}
      feedbackId={!initial && isUuid(query.feedback) ? query.feedback : undefined}
      showHistory={query.history === '1'}
      unavailable={Boolean(query.conversation && !initial)}
      sites={scope.locations.map(({ id, name }) => ({ id, name }))}
      location={scope.location?.id ?? 'all'}
      range={
        query.range === 'all' ? 'all'
          : query.start || query.end ? 'custom'
            : isAssistantRange(query.range) ? query.range : '7'
      }
      start={scope.start}
      end={scope.end}
    />
  )
}
