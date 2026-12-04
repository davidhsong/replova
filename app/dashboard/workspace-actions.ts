'use server'

import { revalidatePath } from 'next/cache'
import type { Query } from '@/lib/pilot/feedback'
import { workspaceScope } from '@/lib/workspaceFeedback'
import { checked } from '@/lib/pilot/access'
import { isUuid } from '@/lib/playbook'

import { saveCorrectivePlan } from '@/lib/saveCorrectivePlan'
import { redirect } from 'next/navigation'
import { isoDay } from '@/lib/pilot/workflow'
import { dashboardUrl } from '@/lib/workspaceFeedback'
import { planSteps, type WorkspaceBook } from '@/lib/dashboardPlan'

export async function markFeedbackReviewed(id: string, query: Query, form: FormData) {
  const { admin, ids } = await workspaceScope(query)
  if (!isUuid(id) || !ids.length) return
  checked(await admin.from('tap_feedback').update({
    reviewed_at: form.get('reviewed') === '1' ? new Date().toISOString() : null,
  }).eq('id', id).in('location_id', ids).eq('is_test', false))
  revalidatePath('/dashboard/feedback')
}

const playbooks = '/dashboard/playbooks'

function field(form: FormData, name: string, length: number) {
  return String(form.get(name) ?? '').trim().slice(0, length)
}

export async function createDashboardPlan(query: Query, form: FormData) {
  const theme = field(form,'theme',100)
  if (!theme) return
  const plan = await saveCorrectivePlan(query,theme)
  redirect(plan.url)
}

export async function updateDashboardPlan(id: string, query: Query, form: FormData) {
  const { admin, ids, workspace } = await workspaceScope(query)
  if (!isUuid(id) || !ids.length) return
  const book = checked(await admin.from('issue_playbooks').select('*')
    .in('location_id',ids).eq('id',id).eq('is_test',false).is('archived_at',null).maybeSingle<WorkspaceBook>())
  if (!book) return
  const previous = book.dashboard_plan
  if (field(form,'version',12) !== String(previous.version ?? 0))
    redirect(dashboardUrl(playbooks, query, { plan:id, notice:'This plan changed while you were editing. Review the latest version and save again.' }))
  const next = { ...previous, version:(previous.version ?? 0) + 1 }
  const step = field(form,'step',25)
  if (step) {
    if (!planSteps(book).some(s => s.key === step)) return
    const value=field(form,'assignee',36)
    const prior=previous.steps?.[step]
    let owner='', ownerId:string|undefined
    if (value==='legacy' || !form.has('assignee')) {
      owner=prior?.owner ?? previous.owner ?? ''
      ownerId=prior ? prior.ownerId : previous.ownerId
    } else if (value) {
      const member=isUuid(value) ? checked(await admin.from('playbook_people').select('id,display_name')
        .eq('workspace_id',workspace.id).eq('id',value).eq('active',true).maybeSingle()) : null
      if (!member) redirect(dashboardUrl(playbooks,query,{plan:id,notice:'This team member is no longer available. Choose another assignee.'}))
      owner=member.display_name
      ownerId=member.id
    }
    next.steps = { ...previous.steps, [step]:{ owner,ownerId,done:form.get('done') === '1',note:field(form,'note',1000) } }
  } else {
    const target = field(form,'target',6)
    const due = field(form,'due',10)
    next.title = field(form,'title',100)
    next.owner = field(form,'owner',120)
    if (next.owner!==previous.owner) delete next.ownerId
    next.due = isoDay(due) ? due : undefined
    next.target = target && Number(target) >= 0 && Number(target) <= 100 ? Number(target) : undefined
    const label = field(form,'measure',120)
    next.measure = label ? { label, baseline:field(form,'measureBaseline',80), followUp:field(form,'measureFollowUp',80) } : undefined
  }
  const write = admin.from('issue_playbooks').update({ dashboard_plan:next }).eq('id',id).eq('location_id',book.location_id)
  const saved = checked(await (previous.version
    ? write.eq('dashboard_plan->>version',String(previous.version))
    : write.is('dashboard_plan->>version',null)).select('id'))
  revalidatePath(playbooks)
  if (!saved?.length) redirect(dashboardUrl(playbooks, query, { plan:id, notice:'This plan changed while you were editing. Review the latest version and save again.' }))
}

export async function editWorkspaceDevice(id: string, currentLocation: string, form: FormData) {
  const location = String(form.get('location') ?? '')
  const name = String(form.get('name') ?? '').trim()
  const placement = String(form.get('placement') ?? '').trim()
  if (![id, currentLocation, location].every(isUuid) || !name || name.length > 100 || !placement || placement.length > 100)
    return { error: 'Enter a valid device name, location, and placement.' }
  const scope = await workspaceScope({})
  const result = await scope.admin.rpc('tap_edit_device', {
    p_workspace:scope.workspace.id, p_from:currentLocation, p_location:location,
    p_device:id, p_name:name, p_placement:placement,
  })
  if (result.error || !result.data) return { error: 'Could not save this device. Refresh the directory and try again.' }
  for (const route of ['/dashboard/devices','/dashboard/feedback','/dashboard/tap','/dashboard/dot']) revalidatePath(route)
  return { ok:true }
}
