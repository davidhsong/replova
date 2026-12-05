'use server'

import { authorizeSources,inspectSources } from '@/lib/evidenceInspection'
import { assistantOwner, ownedThreads, readThread, readTurns, threadFields } from '@/lib/assistantStore'
import { assistantFocus, isAssistantRange, type Conversation, type Evidence, type Focus } from '@/lib/assistantTypes'
import { checked } from '@/lib/pilot/access'
import { isoDay } from '@/lib/pilot/workflow'
import { feedbackPage, workspaceScope } from '@/lib/workspaceFeedback'
import { saveCorrectivePlan } from '@/lib/saveCorrectivePlan'
import { isUuid } from '@/lib/playbook'

export async function listConversations(search = '', offset = 0) {
  const owner = await assistantOwner()
  let query = ownedThreads(owner)
  if (typeof search !== 'string' || !Number.isSafeInteger(offset) || offset < 0)
    throw new Error('Invalid search.')
  if (search.trim())
    query = query.ilike(
      'title',
      '%' +
        search
          .trim()
          .slice(0, 100)
          .replace(/[\\%_]/g, '\\$&') +
        '%',
    )
  return (
    checked(
      await query
        .order('pinned', { ascending: false })
        .order('updated_at', { ascending: false })
        .order('id')
        .range(offset, offset + 29)
        .returns<Conversation[]>(),
    ) ?? []
  )
}
export async function sidebarConversations() {
  const owner = await assistantOwner()
  const threads = ownedThreads(owner)
  return checked(await threads
    .order('pinned', { ascending: false })
    .order('updated_at', { ascending: false })
    .order('id')
    .limit(5)
    .returns<Conversation[]>())?.map(({ id, title, pinned }) => ({ id, title, pinned })) ?? []
}

export async function startConversation(
  title: string,
  location: string,
  range: string,
  focus: Focus,
  start?: string,
  end?: string,
  feedbackId?: string,
) {
  const owner = await assistantOwner()
  if (
    !Object.hasOwn(assistantFocus, focus) ||
    typeof title !== 'string' ||
    !title.trim() ||
    !isAssistantRange(range) ||
    (location !== 'all' && !isUuid(location))
  )
    return { ok: false, message: 'Choose a valid location, date range, and source.' } as const
  if (
    range === 'custom' &&
    (!isoDay(start) || !isoDay(end) || start > end)
  )
    return { ok: false, message: 'Choose a start date on or before the end date.' } as const
  const scope = await workspaceScope(
    { location, range, ...(range === 'custom' ? { start, end } : {}) },
    owner,
  )
  if (range === 'custom' && (scope.start !== start || scope.end !== end))
    return { ok: false, message: 'Custom dates can span up to one year. Choose All time to include older feedback.' } as const
  if (
    feedbackId &&
    (!isUuid(feedbackId) || !(await feedbackPage({ ...scope, q: { entry: feedbackId } }, 0, 1)).total)
  )
    return { ok: false, message: 'The linked feedback is outside this location or date range.' } as const
  const thread = checked(
    await owner.admin
      .from('assistant_conversations')
      .insert({
        workspace_id: owner.workspace.id,
        user_id: owner.account.auth_user_id,
        title: title.trim().slice(0, 100),
        location_ids: scope.ids,
        location_id: scope.location?.id ?? null,
        start_day: scope.start,
        end_day: scope.end,
        focus,
        feedback_id: feedbackId || null,
      })
      .select(threadFields)
      .single<Conversation>(),
  )
  if (!thread) throw new Error('Conversation could not be created.')
  return { ok: true, thread } as const
}
export async function openConversation(id: string) {
  const { owner, thread } = await readThread(id)
  return { thread, turns: await readTurns(owner, id) }
}
export async function editConversation(
  id: string,
  action: 'rename' | 'pin' | 'unpin' | 'archive',
  title?: string,
) {
  const { owner } = await readThread(id)
  if (
    !['rename', 'pin', 'unpin', 'archive'].includes(action) ||
    (action === 'rename' && (typeof title !== 'string' || !title.trim()))
  )
    throw new Error('Invalid conversation change.')
  const patch =
    action === 'archive'
      ? { archived: true }
      : action === 'rename'
        ? { title: title!.trim().slice(0, 100) }
        : { pinned: action === 'pin' }
  checked(
    await owner.admin
      .from('assistant_conversations')
      .update(patch)
      .eq('id', id)
      .eq('workspace_id', owner.workspace.id)
      .eq('user_id', owner.account.auth_user_id),
  )
}
export async function approveConversationPlan(threadId: string, turnId: string) {
  const { owner, thread } = await readThread(threadId)
  const turn = checked(
    await owner.admin
      .from('assistant_turns')
      .select('evidence')
      .eq('conversation_id', thread.id)
      .eq('id', turnId)
      .eq('status', 'complete')
      .single(),
  )
  if (!turn) throw new Error('Proposal unavailable.')
  const evidence = turn.evidence as Evidence
  if (evidence.result) return evidence.result
  if ((await inspectSources(owner,evidence.dependencies || [])).some(r=>!r) || (await authorizeSources(owner,evidence.sources || [])).some(s=>s.unavailable)) throw new Error('A supporting source is unavailable. Investigate again before approving.')
  const proposal = evidence.proposal
  if (!proposal || !thread.location_ids.includes(proposal.location))
    throw new Error('This proposal is unavailable.')
  const plan = await saveCorrectivePlan(
    { location: proposal.location, start: thread.start_day, end: thread.end_day },
    proposal.key,
  )
  if (!plan.id) throw new Error('The supporting concern is no longer available.')
  const result = { id: plan.id, href: plan.url }
  checked(
    await owner.admin
      .from('assistant_turns')
      .update({ evidence: { ...evidence, result } })
      .eq('id', turnId)
      .eq('conversation_id', thread.id),
  )
  return result
}

export async function stopConversationTurn(threadId: string, id: string) {
  const { owner, thread } = await readThread(threadId)
  checked(
    await owner.admin
      .from('assistant_turns')
      .update({ status: 'stopped', message: 'Generation stopped.', updated_at: new Date().toISOString() })
      .eq('conversation_id', thread.id)
      .eq('id', id)
      .in('status', ['retrieving', 'generating']),
  )
}
