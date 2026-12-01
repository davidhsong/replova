'use server'

import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/playbook'
import { pilotContext } from '@/lib/pilot/access'

export async function saveEmployee(id:string | null, form:FormData) {
  const {admin,workspace,account}=await pilotContext()
  const values={
    display_name:String(form.get('name') ?? '').trim(),
    job_title:String(form.get('title') ?? '').trim(),
    department:String(form.get('department') ?? '').trim() || 'General Operations',
    responsibilities:String(form.get('responsibilities') ?? '').trim(),
  }
  if ((id && !isUuid(id)) || values.display_name.length<2 || values.display_name.length>120 ||
    values.job_title.length<2 || values.job_title.length>120 || values.department.length<2 || values.department.length>100 ||
    values.responsibilities.length>2000) return {error:'Check the name, job title and department, then try again.'}
  const people=admin.from('playbook_people')
  const result=await (id ? people.update({...values,updated_at:new Date().toISOString()}).eq('workspace_id',workspace.id).eq('id',id).eq('active',true)
    : people.insert({...values,workspace_id:workspace.id,created_by:account.auth_user_id})).select('id').maybeSingle()
  if(result.error || !result.data) return {error:'Could not save this employee. Try again.'}
  revalidatePath('/dashboard/team')
  revalidatePath('/dashboard/playbook')
  return {ok:true}
}

export async function deleteEmployee(id:string) {
  const {admin,workspace}=await pilotContext()
  if(!isUuid(id)) return {error:'Employee is unavailable.'}
  const {error,data}=await admin.from('playbook_people').update({active:false,updated_at:new Date().toISOString()})
    .eq('workspace_id',workspace.id).eq('id',id).eq('active',true).select('id').maybeSingle()
  if(error || !data) return {error:'Could not remove this employee. Refresh the directory and try again.'}
  revalidatePath('/dashboard/team')
  revalidatePath('/dashboard/playbook')
  return {ok:true}
}
