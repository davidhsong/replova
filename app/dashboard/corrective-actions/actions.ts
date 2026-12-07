'use server'
import {sourceReceipt} from '@/lib/citations'
import {authorizeSources, inspectSources} from '@/lib/evidenceInspection'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { actionPath, actionSeed, readCorrectiveAction } from '@/lib/correctiveActions'
import { dashboardUrl, workspaceScope } from '@/lib/workspaceFeedback'
import type { Query } from '@/lib/pilot/feedback'
import { isUuid } from '@/lib/playbook'

function fields(form: FormData) {
  const value = (name: string) => String(form.get(name) || '').trim()
  return {
    title: value('title'),
    problem: value('problem'),
    steps: value('steps'),
    success: value('success'),
    impact: value('impact'),
    priority: value('priority'),
    method: value('method'),
    days: Number(value('days')),
    due: value('due'),
    person: value('person'),
  }
}
const notices: Record<string, string> = {
  'Connector source changed': 'A selected source changed or was removed. Create a new proposal using current evidence.',
  'Workflow grant changed': 'This workflow grant changed. Review its current definition before starting a new run.',
  'Workflow task differs from grant': 'The proposed task must match the authorized playbook steps and assignment.',
  'Workflow evidence changed': 'The original reports no longer meet the workflow threshold.',
  'Workflow policy review required': 'Current policies changed or conflict. Review the guidance and renew the workflow grant.',
  'Approved playbook requires review': 'Review and authorize the current playbook version in Workflows.',
  'Playbook review required': 'The approved playbook has changed, conflicts with policy, or restricts this execution method. Review the source. If its version changed, create a new proposal using current guidance.',
  'Proposal changed': 'Another change was saved. Review the latest revision.',
  'Task still open': 'Complete the linked task before recording its result.',
  'Change unavailable': 'This transition is unavailable. Review the current state and any required note.',
  'Assignee unavailable': 'Select an active team member.',
  'Monitoring window open': 'The monitoring period is still open.',
  'Invalid proposal': 'Check the proposal fields and monitoring period.',
}
export async function createAction(q: Query, id: string, shownGuidance: string, form: FormData) {
  if (!isUuid(id)) throw new Error('Invalid action.')
  const proposal = fields(form)
  const { scope, location, origin, sources, guidanceVersion } = await actionSeed(q, proposal.problem)
  if ((origin.kind !== 'Manual' || q.feedback) && shownGuidance !== guidanceVersion)
    redirect(
      dashboardUrl(actionPath, q, {
        notice: 'The operating guidance changed. Review the updated draft before saving.',
      }),
    )
  const records=await authorizeSources(scope,sources)
  if(records.some(s=>s.unavailable)) redirect(dashboardUrl(actionPath,q,{notice:'A supporting source changed. Review the current evidence before saving.'}))
  const { error } = await scope.admin.rpc('corrective_change', {
    p_id: id,
    p_location: location.id,
    p_actor: scope.account.auth_user_id,
    p_expected: 0,
    p_op: 'create',
    p_proposal: proposal,
    p_origin: origin,
    p_sources: records.map(sourceReceipt),
  })
  if (error)
    redirect(
      dashboardUrl(actionPath, q, {
        notice: notices[error.message] || 'Could not save this proposal. Review the fields and try again.',
      }),
    )
  revalidatePath(actionPath)
  redirect(dashboardUrl(actionPath, { location: location.id, id }))
}
export async function changeAction(
  location: string,
  id: string,
  revision: number,
  op: string,
  form: FormData,
) {
  const scope = await workspaceScope({ location })
  const action = await readCorrectiveAction(scope, id)
  if (['approve', 'start'].includes(op) &&
    (await inspectSources(scope, action.sources.filter(s => s.kind === 'Connector').map(s => s.citation))).some(r => !r))
    redirect(dashboardUrl(actionPath, { location, id, notice: notices['Connector source changed'] }))
  const { error } = await scope.admin.rpc('corrective_change', {
    p_id: id,
    p_location: location,
    p_actor: scope.account.auth_user_id,
    p_expected: revision,
    p_op: op,
    p_note: String(form.get('note') || '').trim(),
    p_proposal: op === 'edit' ? fields(form) : {},
  })
  revalidatePath(actionPath)
  if (!error && op === 'start') revalidatePath('/dashboard/playbook')
  redirect(
    dashboardUrl(actionPath, {
      location,
      id,
      notice: error
        ? notices[error.message] || 'Could not save this change. Check the current state and try again.'
        : undefined,
    }),
  )
}
