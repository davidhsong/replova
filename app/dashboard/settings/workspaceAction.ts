'use server'

import { revalidatePath } from 'next/cache'
import { normalizeWorkspaceName } from '@/lib/accountOnboarding'
import { checked, pilotContext } from '@/lib/pilot/access'
import { isUuid } from '@/lib/playbook'

export async function setFeedbackAnalysis(locationId: string, enabled: boolean) {
  if (!isUuid(locationId) || typeof enabled !== 'boolean') throw new Error('Invalid feedback setting.')
  const { admin } = await pilotContext(locationId)
  checked(await admin.from('tap_analysis_locations').update({ enabled })
    .eq('location_id', locationId).select('enabled').single())
  revalidatePath('/dashboard', 'layout')
}

export async function renameWorkspace(form: FormData) {
  const name = normalizeWorkspaceName(form.get('name'))
  if (!name) throw new Error('Enter a workspace name between 2 and 200 characters.')
  const { admin, workspace, account } = await pilotContext()
  const { error } = await admin.from('business_workspaces').update({ name }).eq('id',workspace.id).eq('account_id',account.id)
  if (error) throw new Error('Unable to save workspace name.')
  revalidatePath('/dashboard','layout')
}

export async function renameLocation(locationId: string, form: FormData) {
  const name = normalizeWorkspaceName(form.get('name'))
  if (!isUuid(locationId) || !name) throw new Error('Enter a location name between 2 and 200 characters.')
  const { admin, workspace, account, locations } = await pilotContext()
  if (!locations.some(location => location.id === locationId && location.workspace_id === workspace.id))
    throw new Error('This location is unavailable.')
  checked(await admin.from('restaurants').update({ name })
    .eq('id',locationId).eq('workspace_id',workspace.id).eq('owner_email',account.owner_email)
    .eq('active',true).select('id').single())
  revalidatePath('/dashboard','layout')
}
