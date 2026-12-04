'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { assistantOwner, threadFields } from '@/lib/assistantStore'
import type { Conversation } from '@/lib/assistantTypes'
import { checked } from '@/lib/pilot/access'
import type { Query } from '@/lib/pilot/feedback'
import { issueDirectory } from '@/lib/recurringIssues'
import { saveCorrectivePlan } from '@/lib/saveCorrectivePlan'
import { dashboardUrl, feedbackScope } from '@/lib/workspaceFeedback'

async function readCase(q: Query) {
  const scope = await feedbackScope(q)
  const issue = (await issueDirectory(scope)).find(
    (i) => i.location === q.location && i.pattern === q.pattern,
  )
  if (!issue || !scope.account.auth_user_id) throw new Error('Issue unavailable in this workspace.')
  return { scope, issue }
}
export async function beginIssueInvestigation(q: Query) {
  await assistantOwner()
  const { scope, issue } = await readCase(q)
  if (issue.count < 2) throw new Error('The selected period requires two supporting submissions.')
  const thread = checked(
    await scope.admin
      .from('assistant_conversations')
      .insert({
        user_id: scope.account.auth_user_id,
        workspace_id: scope.workspace.id,
        location_id: issue.location,
        location_ids: [issue.location],
        issue_pattern: issue.pattern,
        issue_title: issue.title,
        issue_category: issue.category,
        title: issue.title,
        start_day: scope.start,
        end_day: scope.end,
        focus: 'auto',
      })
      .select(threadFields)
      .single<Conversation>(),
  )
  if (!thread) throw new Error('Could not start investigation.')
  return {
    id: thread.id,
    question:
      'Investigate this recurring issue. Separate confirmed observations, supported contributing factors, unverified hypotheses, missing information and recommended next steps. Check the procedures and operational constraints. Identify missing schedule evidence. Never assign responsibility or infer misconduct from anonymous feedback or staffing correlations.',
  }
}
export async function changeIssue(q: Query, previous: number, stage: string, form: FormData) {
  const { scope, issue } = await readCase(q)
  const path = dashboardUrl('/dashboard/themes', q)
  if (!['Action in progress', 'Monitoring', 'Resolved', 'Reopened'].includes(stage))
    throw new Error('Unknown transition.')
  if ((issue.events[0]?.id ?? 0) !== previous) redirect(path + '&notice=changed')
  const saved = checked(
    await scope.admin.rpc('record_recurring_transition', {
      p_location: issue.location,
      p_pattern: issue.pattern,
      p_start: scope.start,
      p_end: scope.end,
      p_actor: scope.account.auth_user_id,
      p_stage: stage,
      p_plan: null,
      p_note: String(form.get('note') ?? '')
        .trim()
        .slice(0, 800),
      p_previous: previous,
    }),
  )
  // The database linked the saved evidence and plan in the same transaction.
  // Drafting can fail independently without discarding the approved action.
  if (saved && stage === 'Action in progress') {
    const draft = await saveCorrectivePlan(
      { location: issue.location, start: scope.start, end: scope.end },
      issue.category,
    ).catch(() => null)
    if (!draft?.id) redirect(path + '&notice=draft')
  }
  revalidatePath('/dashboard/themes')
  redirect(path + (saved ? '' : '&notice=criteria'))
}
