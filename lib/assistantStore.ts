import 'server-only'
import { authorizeTurns } from './evidenceInspection'
import { dashboardOwnership } from './dashboardOwnership'
import { checked, pilotContext } from '@/lib/pilot/access'
import { isUuid } from '@/lib/playbook'
import { getPlanLimits } from '@/lib/planLimits'
import type { AssistantTurn, Conversation } from './assistantTypes'

export const threadFields = 'id,title,feedback_id,issue_pattern,location_ids,location_id,start_day,end_day,focus,pinned,updated_at'
export const turnFields = 'id,question,status,answer,evidence,follow_ups,message,created_at'
export async function assistantOwner() {
  const ctx = await pilotContext()
  if (!ctx.account.auth_user_id || !getPlanLimits(ctx.account.plan).sentiment)
    throw new Error('Workspace analysis requires Growth or Agency.')
  if ((await dashboardOwnership()).restaurants.length && !ctx.locations.length)
    throw new Error('An active subscription is required.')
  return ctx
}
type Owner = Awaited<ReturnType<typeof assistantOwner>>
export function ownedThreads(owner: Owner) {
  const ids = owner.locations
    .filter((site) => site.workspace_id === owner.workspace.id)
    .map((site) => site.id)
  return owner.admin
    .from('assistant_conversations')
    .select(threadFields)
    .eq('user_id', owner.account.auth_user_id)
    .eq('workspace_id', owner.workspace.id)
    .eq('archived', false)
    .containedBy('location_ids', ids)
}
export async function readThread(id: string) {
  if (!isUuid(id)) throw new Error('Conversation unavailable.')
  const owner = await assistantOwner()
  const thread = checked(await ownedThreads(owner).eq('id', id).maybeSingle<Conversation>())
  if (!thread) throw new Error('Conversation unavailable.')
  return { owner, thread }
}
export async function readTurns(owner: Owner, id: string) {
  // Recover a lease left behind by a terminated process. Model dispatch is separately deduplicated.
  checked(
    await owner.admin
      .from('assistant_turns')
      .update({ status: 'failed', message: 'This request was interrupted. Retry to recover the answer.' })
      .eq('conversation_id', id)
      .in('status', ['retrieving', 'generating'])
      .lt('updated_at', new Date(Date.now() - 120_000).toISOString()),
  )
  return authorizeTurns(owner,
    checked(
      await owner.admin
        .from('assistant_turns')
        .select(turnFields)
        .eq('conversation_id', id)
        .order('created_at')
        .returns<AssistantTurn[]>(),
    ) ?? []
  )
}
