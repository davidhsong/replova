import 'server-only'
import { checked } from '@/lib/pilot/access'
import type { WorkspaceScope } from './workspaceFeedback'

export type TeamMember = { id:string; display_name:string; job_title:string; department:string; responsibilities:string;
  is_workspace_owner:boolean; contact_email?:string; contact_phone?:string; contact_notes?:string }
export type TeamOptionKind = 'department' | 'title'
export type TeamOption = { id:string; kind:TeamOptionKind; name:string }
type TeamStats = { id:string; private_count:number; public_count:number }

export async function teamDirectory(scope: Pick<WorkspaceScope,'admin'|'workspace'>, includeContacts=false) {
  const fields='id,display_name,job_title,department,responsibilities,is_workspace_owner'
  return checked(await scope.admin.from('playbook_people').select(includeContacts ? fields+',contact_email,contact_phone,contact_notes' : fields)
    .eq('workspace_id',scope.workspace.id).eq('active',true).order('is_workspace_owner',{ascending:false})
    .order('display_name').order('id').returns<TeamMember[]>()) ?? []
}

export async function teamOptions(scope: Pick<WorkspaceScope,'admin'|'workspace'>) {
  return checked(await scope.admin.from('team_directory_options').select('id,kind,name')
    .eq('workspace_id',scope.workspace.id).order('name').order('id').returns<TeamOption[]>()) ?? []
}

export async function teamStats(scope: Pick<WorkspaceScope,'admin'|'workspace'|'ids'>, employee?:string) {
  if (!scope.ids.length) return [] as TeamStats[]
  return checked(await scope.admin.rpc('dashboard_team_stats',{
    p_workspace:scope.workspace.id,p_locations:scope.ids,p_employee:employee ?? null,
  })) as TeamStats[]
}

export const employeeFeedbackUrl = (id:string) => '/dashboard/feedback?' + new URLSearchParams({employee:id,location:'all',range:'all'})

export async function employeeReviews(scope:Pick<WorkspaceScope,'admin'|'workspace'|'ids'>, id:string) {
  if (!scope.ids.length) return []
  return checked(await scope.admin.rpc('dashboard_employee_reviews',{
    p_workspace:scope.workspace.id,p_locations:scope.ids,p_employee:id,
  })) as {comment:string;rating:number;received_at:string|null}[]
}
