import 'server-only'
import { checked } from '@/lib/pilot/access'
import type { WorkspaceScope } from './workspaceFeedback'

export type TeamMember = { id:string; display_name:string; job_title:string; department:string; responsibilities:string;
  is_workspace_owner:boolean; contact_email?:string; contact_phone?:string; contact_notes?:string }
export type TeamOptionKind = 'department' | 'title'
export type TeamOption = { id:string; kind:TeamOptionKind; name:string; authority_rank:number|null }
export type TeamHierarchySettings = { manual:boolean; version:number }
type TeamStats = { id:string; private_count:number; public_count:number }

async function readTeamPages<T>(page:(from:number,to:number)=>PromiseLike<{data:T[]|null;error:unknown}>) {
  const size=500
  const rows:T[]=[]
  for (let from=0;;from+=size) {
    const batch=checked(await page(from,from+size-1)) ?? []
    rows.push(...batch)
    if (batch.length<size) return rows
  }
}

export async function teamDirectory(scope: Pick<WorkspaceScope,'admin'|'workspace'>, includeContacts=false) {
  const fields='id,display_name,job_title,department,responsibilities,is_workspace_owner'
  return readTeamPages<TeamMember>((from,to)=>scope.admin.from('playbook_people').select(includeContacts ? fields+',contact_email,contact_phone,contact_notes' : fields)
    .eq('workspace_id',scope.workspace.id).eq('active',true).order('is_workspace_owner',{ascending:false})
    .order('display_name').order('id').range(from,to).returns<TeamMember[]>())
}

export async function teamOptions(scope: Pick<WorkspaceScope,'admin'|'workspace'>) {
  return readTeamPages<TeamOption>((from,to)=>scope.admin.from('team_directory_options').select('id,kind,name,authority_rank')
    .eq('workspace_id',scope.workspace.id).order('name').order('id').range(from,to).returns<TeamOption[]>())
}

export async function teamHierarchySettings(scope: Pick<WorkspaceScope,'admin'|'workspace'>):Promise<TeamHierarchySettings> {
  const row=checked(await scope.admin.from('business_workspaces').select('team_hierarchy_manual,team_hierarchy_version')
    .eq('id',scope.workspace.id).single())
  if (!row) throw new Error('Team hierarchy is unavailable')
  return {manual:row.team_hierarchy_manual,version:row.team_hierarchy_version}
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
