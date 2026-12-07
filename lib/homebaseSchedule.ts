type Row = Record<string, unknown>
type Person = { id: number; name: string; roles: string[] }
type Shift = { id: number; person: number; role: string; start: string; end: string; updated: string }

export type HomebaseSnapshot = {
  site: string
  location: { id: string; name: string; timezone: string }
  leadRole: string
  from: string
  through: string
  syncedAt: string
  roster: Person[]
  shifts: Shift[]
}

const text = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 100) : ''
const id = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0
const instant = (value: unknown) => {
  const raw = text(value)
  return /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) && Number.isFinite(Date.parse(raw))
    ? new Date(raw).toISOString() : ''
}

export function homebaseLocation(row: Row): HomebaseSnapshot['location'] | null {
  const id = text(row.uuid), name = text(row.name), timezone = text(row.time_zone)
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) || !name || !timezone) return null
  try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }) } catch { return null }
  return { id, name, timezone }
}

export function homebaseSnapshot(
  selection: Pick<HomebaseSnapshot, 'site' | 'location' | 'leadRole' | 'from' | 'through' | 'syncedAt'>,
  employees: Row[], shifts: Row[],
): HomebaseSnapshot {
  const roster = employees.flatMap(row => {
    const job = row.job && typeof row.job === 'object' ? row.job as Row : {}
    const name = [text(row.first_name),text(row.last_name)].filter(Boolean).join(' ')
    if (!id(row.id) || !name || job.archived_at) return []
    const roles = [job.default_role, ...(Array.isArray(job.roles) ? job.roles.map(role => role?.name) : [])]
    return [{ id:row.id, name, roles:[...new Set(roles.map(text).filter(Boolean))] }]
  })
  const people = new Set(roster.map(person=>person.id))
  const latest = new Map<number, Row>()
  for (const row of shifts) {
    if (!id(row.id)) continue
    const existing=latest.get(row.id)
    if (!existing || instant(row.updated_at)>=instant(existing.updated_at)) latest.set(row.id,row)
  }
  const published: Shift[] = []
  for (const row of latest.values()) {
    const start=instant(row.start_at), end=instant(row.end_at), role=text(row.role), updated=instant(row.updated_at)
    if (!id(row.id) || !id(row.user_id) || !people.has(row.user_id) || !start || end<=start || !role ||
      row.published!==true || row.scheduled!==true || row.open!==false) continue
    published.push({id:row.id,person:row.user_id,role,start,end,updated})
  }
  return {...selection,roster,shifts:published}
}

export function scheduleEvidence(snapshot: HomebaseSnapshot | null, report: { site:string; at:string }, now=Date.now()) {
  if (!snapshot || report.site!==snapshot.site) return null
  const at=instant(report.at)
  if (!at) return null
  const { name, timezone }=snapshot.location
  const local=new Intl.DateTimeFormat('en-US',{timeZone:timezone,dateStyle:'medium',timeStyle:'short'})
  const synced=Date.parse(snapshot.syncedAt)
  if (!Number.isFinite(synced)) return null
  const detail=(body:string) => body+' Last successful Homebase sync '+local.format(synced)+' ('+timezone+').'
  if (now-synced>12*60*60*1000 || at<snapshot.from || at>=snapshot.through)
    return { status:'stale' as const, text:detail('The Homebase schedule for '+name+' is stale or does not cover this report. Verify coverage before assigning follow-up.') }
  const leads=snapshot.shifts.filter(shift=>shift.role.toLowerCase()===snapshot.leadRole.toLowerCase() && shift.start<=at && at<shift.end)
  if (!leads.length) return { status:'none' as const, text:detail('No scheduled '+snapshot.leadRole+' is listed for '+name+' at '+local.format(Date.parse(at))+'.') }
  const shifts=leads.map(shift=>({
    id:shift.id,
    name:snapshot.roster.find(person=>person.id===shift.person)!.name,
    window:local.formatRange(Date.parse(shift.start),Date.parse(shift.end)),
  }))
  const distinct=[...new Set(leads.map(shift=>shift.person))]
  const summary=shifts.map(shift=>shift.name+' ('+shift.window+')').join(', ')
  if (distinct.length>1)
    return { status:'overlap' as const, text:detail('Multiple leads were scheduled for '+name+': '+summary+'. Verify coverage before picking an assignee.'), shifts }
  return { status:'scheduled' as const, name:shifts[0].name,
    text:detail('Scheduled lead for '+name+': '+summary+'. The published schedule does not establish attendance.'), shifts }
}

export function scheduleFollowUp(evidence: NonNullable<ReturnType<typeof scheduleEvidence>>) {
  return {
    draft:'1. Review the linked customer report and check the pickup handoff at the location.\n2. Confirm who handled the shift before assigning follow-up.\n3. Record what was checked and the proposed correction in the workspace task.',
    timing:'Before the next comparable pickup period',
    recommendation:'Review pickup handoff',
    reason:'The customer report warrants a local check of the pickup handoff. '+evidence.text,
    role:evidence.status==='scheduled'?'Shift lead' as const:'Workspace owner' as const,
    followUp:'Record who reviewed the handoff, what they checked, and whether the correction addressed the report.',
  }
}
