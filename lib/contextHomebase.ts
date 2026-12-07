import 'server-only'

import type { approvedScope } from './approvedDashboard'
import { checked } from './pilot/access'
import { homebaseLocation, homebaseSnapshot, type HomebaseSnapshot } from './homebaseSchedule'

type Scope = Awaited<ReturnType<typeof approvedScope>>
const setting = 'homebase-schedule'
const api = 'https://api.joinhomebase.com'
const day = 86_400_000

export function homebaseEnabled(workspace: string) {
  return process.env.CONTEXT_HOMEBASE_ENABLED === 'true' &&
    workspace === process.env.CONTEXT_HOMEBASE_WORKSPACE && !!process.env.CONTEXT_HOMEBASE_API_KEY
}

async function list(path: string, field: string, query: Record<string,string> = {}) {
  const rows: Record<string,unknown>[] = []
  for (let page=1; page<=20; page++) {
    const url = new URL(path,api)
    url.search = new URLSearchParams({...query,page:String(page),per_page:'100'}).toString()
    const response = await fetch(url,{
      headers:{ Authorization:'Bearer '+process.env.CONTEXT_HOMEBASE_API_KEY, Accept:'application/vnd.homebase-v1+json' },
      cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000),
    })
    if (!response.ok) throw new Error('Homebase did not confirm this sync.')
    const data = await response.json()
    const batch = Array.isArray(data)?data:data?.[field]
    if (!Array.isArray(batch)||batch.some(row=>!row||typeof row!=='object'))
      throw new Error('Homebase returned an unexpected response.')
    rows.push(...batch)
    const next=/(?:^|,)\s*<[^>]+>;\s*rel="next"/.test(response.headers.get('link')||'')
    const total=Number(response.headers.get('total')||'0')
    if (!next && (total ? rows.length>=total : batch.length<100)) return rows
    if (!batch.length) break
  }
  throw new Error('Homebase returned more records than this pilot can sync.')
}

const preference = (scope:Scope) => scope.admin.from('dashboard_preferences')
const identity = (scope:Scope) => ({workspace_id:scope.workspace.id,user_id:scope.user.id,setting})

async function readSaved(scope: Scope) {
  if (!homebaseEnabled(scope.workspace.id)) return null
  const row=checked(await preference(scope).select('value').match(identity(scope)).maybeSingle())
  return (row?.value as HomebaseSnapshot | undefined) ?? null
}

export async function homebaseSaved(scope: Scope) {
  const snapshot=await readSaved(scope)
  return snapshot && scope.ids.includes(snapshot.site) ? snapshot : null
}

export async function homebaseLocations(scope: Scope) {
  if (!homebaseEnabled(scope.workspace.id)) throw new Error('Homebase is unavailable.')
  return (await list('/locations','locations')).flatMap(row=>{
    const location=homebaseLocation(row)
    return location?[location]:[]
  })
}

export async function syncHomebase(scope: Scope, site:string, remote:string, leadRole:string, expectedSync?:string) {
  if (!scope.ids.includes(site) || !leadRole || leadRole.length>100) throw new Error('Select a location and enter its scheduled lead role.')
  const prior=await readSaved(scope)
  if (expectedSync && prior?.syncedAt!==expectedSync) throw new Error('The selected schedule has changed.')
  const now=Date.now()
  const location=(await homebaseLocations(scope)).find(location=>location.id===remote)
  if (!location) throw new Error('Select a location from this Homebase account.')
  const from=new Date(now-7*day).toISOString(), through=new Date(now+14*day).toISOString()
  const path='/locations/'+encodeURIComponent(location.id)
  const [employees,shifts]=await Promise.all([
    list(path+'/employees','employees'),
    list(path+'/shifts','shifts',{start_date:new Date(now-8*day).toISOString(),end_date:through,with_note:'false'}),
  ])
  const value=homebaseSnapshot({site,location,leadRole,from,through,syncedAt:new Date(now).toISOString()},employees,shifts)
  if (!prior) {
    checked(await preference(scope).insert({...identity(scope),value}))
    return
  }
  const saved=checked(await preference(scope).update({value}).match(identity(scope))
    .eq('value->>syncedAt', prior.syncedAt).select('setting').maybeSingle())
  if (!saved) throw new Error('The selected schedule has changed.')
}
