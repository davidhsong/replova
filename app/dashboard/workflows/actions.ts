'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/playbook'
import { checked } from '@/lib/pilot/access'
import { dashboardUrl, workspaceScope } from '@/lib/workspaceFeedback'

const path = '/dashboard/workflows'
export async function manageWorkflow(site: string, id: string, expected: number, form: FormData) {
  if (!isUuid(site) || !isUuid(id) || !Number.isSafeInteger(expected) || expected < 0)
    throw new Error('Invalid workflow request.')
  const scope = await workspaceScope({ location: site })
  const operation = String(form.get('operation') || '')
  if (!['activate', 'pause', 'check'].includes(operation)) throw new Error('Invalid workflow operation.')
  if (
    (expected || operation === 'check') &&
    !checked(
      await scope.admin
        .from('workflow_rules')
        .select('id')
        .eq('id', id)
        .eq('location_id', site)
        .maybeSingle(),
    )
  )
    throw new Error('Workflow unavailable.')
  const { error, data } =
    operation === 'check'
      ? await scope.admin.rpc('advance_workflow', {
          p_rule: id,
          p_actor: scope.account.auth_user_id,
          p_expected: expected,
        })
      : await scope.admin.rpc('configure_workflow', {
          p_id: id,
          p_site: site,
          p_actor: scope.account.auth_user_id,
          p_expected: expected,
          p_operation: operation,
          p_pattern: form.get('pattern'),
          p_book: form.get('book'),
          p_book_version: Number(form.get('version')),
          p_minimum: Number(form.get('minimum')),
          p_approval: form.get('approval'),
        })
  const known = [
    'Workflow revision changed',
    'Workflow grant changed',
    'Individual approval required by operating context',
    'Recurring issue unavailable',
    'Task instructions exceed supported limits',
    'Task assignee unavailable',
    'Invalid workflow definition',
    'Approved playbook requires review',
    'Review workflow before retry',
  ]
  const notice = error
    ? known.includes(error.message)
      ? error.message
      : 'Unable to save this workflow. Check for an existing rule for the issue and review the current playbook.'
    : operation === 'check'
      ? String(data)
      : operation === 'pause'
        ? 'Workflow paused.'
        : 'Workflow authorized.'
  revalidatePath(path)
  revalidatePath('/dashboard/corrective-actions')
  redirect(dashboardUrl(path, { location: site, rule: expected > 0 || !error ? id : undefined, notice }))
}
