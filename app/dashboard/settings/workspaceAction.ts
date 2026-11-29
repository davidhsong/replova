'use server'

import { revalidatePath } from 'next/cache'
import { normalizeWorkspaceName } from '@/lib/accountOnboarding'
import { pilotContext } from '@/lib/pilot/access'

export async function renameWorkspace(form: FormData) {
  const name = normalizeWorkspaceName(form.get('name'))
  if (!name) throw new Error('Enter a workspace name between 2 and 200 characters.')
  const { admin, workspace, account } = await pilotContext()
  const { error } = await admin.from('business_workspaces').update({ name }).eq('id',workspace.id).eq('account_id',account.id)
  if (error) throw new Error('Unable to save workspace name.')
  revalidatePath('/dashboard','layout')
}
