import 'server-only'
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto'
import { BASE_URL } from '@/lib/baseUrl'
import { checked } from '@/lib/pilot/access'
import { ConnectorError, contextNonce, hashContext, type ContextAdmin, type DriveActor } from './contextDrive'
import { calendarEventId, calendarEventLink, calendarInstant, calendarTimezone } from './calendarEvent'

const root = 'https://www.googleapis.com/calendar/v3/'
const redirect = new URL('/api/dashboard/connections/calendar/callback', BASE_URL).href
const calendarScopes = ['https://www.googleapis.com/auth/calendar.calendarlist.readonly', 'https://www.googleapis.com/auth/calendar.events.owned']
const key = () => Buffer.from(process.env.CONTEXT_CALENDAR_ENCRYPTION_KEY || '', 'base64')
const testId = () => process.env.CONTEXT_CALENDAR_TEST_CALENDAR
const productionDatabase = () => process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://rxapxrlkfjpauounengo.supabase.co'
const productionOrigin = BASE_URL === 'https://www.replova.app'
const founderEmail = () => process.env.CONTEXT_CONNECTOR_FOUNDER_EMAIL?.trim().toLowerCase()
const publicCalendar = () => productionDatabase() && productionOrigin && process.env.CONTEXT_CALENDAR_RELEASE === 'owner'
const ownerMayConnect = (email?: string) => !productionOrigin || publicCalendar() || email?.toLowerCase() === founderEmail()
export function calendarConfigured(workspace: string) {
  if ((productionDatabase() || productionOrigin) &&
    !(productionDatabase() && productionOrigin && (publicCalendar() || (founderEmail() && workspace === process.env.CONTEXT_CALENDAR_PILOT_WORKSPACE))))
    return false
  return process.env.CONTEXT_CALENDAR_ENABLED === 'true' && !!process.env.CONTEXT_CALENDAR_CLIENT_ID &&
    !!process.env.CONTEXT_CALENDAR_CLIENT_SECRET && (publicCalendar() || !!testId()) && key().length === 32
}

type Connection = { id: string; workspace_id: string; subject: string; email: string; credential: string }
type CalendarActor = DriveActor & { user: { email?: string } }
type Selection = { id: string; calendar_id: string; connection_id: string; title: string; timezone: string; synced_at: string | null }
type CalendarDelivery = { grant_id: string; calendar_id: string; timezone: string; start_at: string; end_at: string; status: string }
type EventItem = { id?: string; status?: string; visibility?: string; summary?: string; htmlLink?: string;
  start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string }; extendedProperties?: { private?: Record<string,string> } }

async function connection(admin: ContextAdmin, w: string) {
  return checked(await admin.from('context_calendar_connections').select('*').eq('workspace_id',w).maybeSingle<Connection>())
}
export async function calendarSelection(admin: ContextAdmin, w: string) {
  if (!calendarConfigured(w)) return null
  const grants = admin.from('context_calendar_grants').select('*').eq('workspace_id',w)
  return checked(await (publicCalendar() ? grants : grants.eq('calendar_id',testId()!)).maybeSingle<Selection>())
}

function aad(conn: Pick<Connection, 'id'|'workspace_id'|'subject'>) {
  return Buffer.from(JSON.stringify(['calendar',conn.workspace_id,conn.id,conn.subject]))
}
function seal(token: string, conn: Pick<Connection, 'id'|'workspace_id'|'subject'>) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), nonce)
  cipher.setAAD(aad(conn))
  return Buffer.concat([nonce,cipher.update(token),cipher.final(),cipher.getAuthTag()]).toString('base64')
}
function unseal(conn: Connection) {
  const data = Buffer.from(conn.credential,'base64')
  const cipher = createDecipheriv('aes-256-gcm',key(),data.subarray(0,12))
  cipher.setAAD(aad(conn)); cipher.setAuthTag(data.subarray(-16))
  return Buffer.concat([cipher.update(data.subarray(12,-16)),cipher.final()]).toString()
}

async function requestToken(fields: Record<string,string>) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method:'POST', cache:'no-store', redirect:'error', signal:AbortSignal.timeout(8000),
    body:new URLSearchParams({client_id:process.env.CONTEXT_CALENDAR_CLIENT_ID!,client_secret:process.env.CONTEXT_CALENDAR_CLIENT_SECRET!,...fields}),
  })
  const data = await response.json()
  if (!response.ok || typeof data.access_token !== 'string')
    return { revoked: data.error === 'invalid_grant' } as const
  return { access: data.access_token as string, refresh: data.refresh_token as string | undefined,
    scopes: String(data.scope || '').split(' ') }
}
async function token({admin,workspace,user}: DriveActor, conn: Connection) {
  const result = await requestToken({ grant_type:'refresh_token', refresh_token:unseal(conn) })
  if (result.revoked) await admin.rpc('context_calendar_disconnect',{w:workspace.id,actor:user.id,expected:conn.id}).then(checked)
  if (!result.access) throw new ConnectorError('Reconnect Google Calendar and try again.')
  return result.access
}
async function api(path: string, access: string, params: Record<string,string> = {}, payload?: object) {
  return fetch(root+path+'?'+new URLSearchParams(params),{
    method:payload?'POST':'GET',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000),
    headers:{Authorization:'Bearer '+access,...(payload&&{'Content-Type':'application/json'})},
    body:payload&&JSON.stringify(payload),
  })
}

export async function startCalendar({admin,workspace,user}: CalendarActor) {
  if (!calendarConfigured(workspace.id) || !ownerMayConnect(user.email))
    throw new ConnectorError('Google Calendar setup is pending.')
  const state = contextNonce()
  const verifier = contextNonce()
  const conn = await connection(admin,workspace.id)
  checked(await admin.from('context_consents').insert({digest:hashContext(state),workspace_id:workspace.id,actor:user.id,
    purpose:'calendar-oauth',payload:{verifier,connection:conn?.id??null}}))
  return 'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({
    client_id:process.env.CONTEXT_CALENDAR_CLIENT_ID!,redirect_uri:redirect,response_type:'code',state,
    scope:['openid','email',...calendarScopes].join(' '),access_type:'offline',prompt:'consent select_account',
    code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',
  })
}

export async function finishCalendar({admin,workspace,user}: CalendarActor, params: URLSearchParams) {
  const state = params.get('state') || ''
  if (!calendarConfigured(workspace.id) || !ownerMayConnect(user.email) ||
      !/^[A-Za-z0-9_-]{43}$/.test(state)) return 'error'
  const code = params.get('code')
  const digest = hashContext(state)
  const states = admin.from('context_consents')
  const grant = checked(await (code?states.select('payload'):states.delete().select('payload'))
    .eq('digest',digest).eq('workspace_id',workspace.id).eq('actor',user.id).eq('purpose','calendar-oauth')
    .gt('expires_at',new Date().toISOString()).maybeSingle())
  if (!grant) return 'error'
  if (!code) return 'canceled'
  const result = await requestToken({grant_type:'authorization_code',code,redirect_uri:redirect,code_verifier:grant.payload.verifier})
  if (!result.access || !result.refresh || !calendarScopes.every(scope=>result.scopes.includes(scope))) return 'error'
  const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo',{
    headers:{Authorization:'Bearer '+result.access},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),
  })
  const profile = await response.json()
  if (!response.ok || profile.email_verified !== true || typeof profile.email !== 'string' || typeof profile.sub !== 'string') return 'error'
  if (!ownerMayConnect(profile.email)) return 'error'
  const conn = {id:randomUUID(),workspace_id:workspace.id,subject:profile.sub,email:profile.email}
  const saved = checked(await admin.rpc('context_calendar_connect',{w:workspace.id,actor:user.id,state_hash:digest,
    profile:{id:conn.id,subject:conn.subject,email:conn.email,credential:seal(result.refresh,conn)}}))
  return saved?'connected':'error'
}

async function activeConnection(scope: DriveActor) {
  const conn = await connection(scope.admin,scope.workspace.id)
  if (!conn) throw new ConnectorError('Connect Google Calendar first.')
  return conn
}
async function verifyCalendar(access: string, id: string) {
  const response = await api('users/me/calendarList/'+encodeURIComponent(id),access)
  if (!response.ok) return null
  const item = await response.json()
  return item.id === id ? ownedCalendar(item) : null
}
function ownedCalendar(item: {id?: unknown; accessRole?: unknown; timeZone?: unknown; summary?: unknown}) {
  const timezone = typeof item.timeZone === 'string' && calendarTimezone(item.timeZone)
  if (typeof item.id !== 'string' || item.accessRole !== 'owner' || !timezone || typeof item.summary !== 'string') return null
  return { id:item.id,title:item.summary.slice(0,150),timezone }
}

export async function calendarSettings(admin: ContextAdmin,w: string) {
  const configured = calendarConfigured(w)
  const [conn,selected] = configured ? await Promise.all([connection(admin,w),calendarSelection(admin,w)]) : [null,null]
  return { configured, email: conn?.email, selected, status: !configured?'Unavailable':selected?'Connected':'Disconnected',
    sync: selected?.synced_at ? Date.parse(selected.synced_at) : null, sources: [] }
}
export async function calendarChoices(scope: DriveActor) {
  const conn = await activeConnection(scope)
  const access = await token(scope,conn)
  if (!publicCalendar()) {
    const choice = await verifyCalendar(access,testId()!)
    return { calendars:choice?[choice]:[] }
  }
  const calendars: NonNullable<ReturnType<typeof ownedCalendar>>[] = []
  let pageToken = ''
  do {
    const response = await api('users/me/calendarList',access,{
      minAccessRole:'owner', maxResults:'250', fields:'nextPageToken,items(id,accessRole,summary,timeZone)',
      ...(pageToken && {pageToken}),
    })
    if (!response.ok) throw new ConnectorError('Google Calendar could not list your calendars. Try again.')
    const data = await response.json()
    for (const item of data.items ?? []) {
      const choice = ownedCalendar(item)
      if (choice) calendars.push(choice)
    }
    pageToken = data.nextPageToken || ''
  } while (pageToken)
  return { calendars }
}
export async function chooseCalendar(scope: DriveActor,id: string|null) {
  if (id && !publicCalendar() && id!==testId()) throw new ConnectorError('Choose the dedicated test calendar.')
  const conn = await activeConnection(scope)
  const selection = id ? await verifyCalendar(await token(scope,conn),id) : null
  if (id && !selection) throw new ConnectorError('This calendar must be owned by the connected account.')
  const selected = checked(await scope.admin.rpc('context_calendar_select',{w:scope.workspace.id,actor:scope.user.id,connection:conn.id,selection}))
  if (id && !selected) throw new ConnectorError('The Calendar connection changed. Try again.')
  return { selected }
}

export async function syncCalendar(scope: DriveActor) {
  const selected = await calendarSelection(scope.admin,scope.workspace.id)
  if (!selected) return false
  let events = null
  try {
    const conn = await activeConnection(scope)
    if (conn.id !== selected.connection_id) return false
    const access = await token(scope,conn)
    const meta = await verifyCalendar(access,selected.calendar_id)
    if (meta?.timezone === selected.timezone) {
      const now = Date.now()
      const response = await api('calendars/'+encodeURIComponent(selected.calendar_id)+'/events',access,{
        timeMin:new Date(now-7*86400000).toISOString(),timeMax:new Date(now+90*86400000).toISOString(),
        maxResults:'50',singleEvents:'true',orderBy:'startTime',fields:'items(id,status,visibility,summary,htmlLink,start,end)',
      })
      if (response.ok) {
        const data = await response.json()
        events = (data.items as EventItem[] || []).flatMap(item=>{
          const link = calendarEventLink(item.htmlLink)
          const starts = item.start?.dateTime||item.start?.date
          const ends = item.end?.dateTime||item.end?.date
          if (!link || !item.id || !item.summary || !starts || !ends || item.status==='cancelled' ||
             ['private','confidential'].includes(item.visibility||'')) return []
          const title = item.summary.slice(0,250)
          const body = title+'\nCalendar: '+selected.title+'\nStarts: '+starts+'\nEnds: '+ends+'\nTime zone: '+selected.timezone
          return [{id:item.id,title,body,digest:hashContext(body),link}]
        })
      }
    }
  } catch {
    // An unavailable grant should contribute no context.
  }
  return checked(await scope.admin.rpc('context_calendar_sync',{w:scope.workspace.id,actor:scope.user.id,selected:selected.id,events}))
}

export function calendarTimes(start: string,end: string,zone: string) {
  const starts = calendarInstant(start,zone), ends = calendarInstant(end,zone)
  if (!starts || !ends || Date.parse(starts)<=Date.now() || Date.parse(ends)<=Date.parse(starts) ||
      Date.parse(starts)>Date.now()+90*86400000 || Date.parse(ends)-Date.parse(starts)>86400000)
    throw new ConnectorError('Enter a future start and end in the selected calendar time zone. Choose unambiguous times within 90 days and a duration of at most one day.')
  return { starts,ends }
}

export async function deliverCalendar(scope: DriveActor,site: string,issue: string) {
  if (!calendarConfigured(scope.workspace.id)) return false
  const {admin,workspace,user} = scope
  const approved = checked(await admin.from('dashboard_cases').select('dashboard_internal_tasks!inner(instruction,owner_id,context_calendar_deliveries(*)),restaurants!inner(workspace_id,active)')
    .eq('id',issue).eq('location_id',site).eq('stage','sent').eq('restaurants.workspace_id',workspace.id)
    .eq('restaurants.active',true).eq('dashboard_internal_tasks.owner_id',user.id)
    .maybeSingle<{dashboard_internal_tasks:{instruction:string;context_calendar_deliveries:CalendarDelivery|null}}>())
  const task = approved?.dashboard_internal_tasks
  const run = task?.context_calendar_deliveries
  if (!task || !run) return false
  if (run.status==='confirmed') return true
  const selected = await calendarSelection(admin,workspace.id)
  if (!selected || selected.id!==run.grant_id || selected.calendar_id!==run.calendar_id || selected.timezone!==run.timezone) return false
  const conn = await activeConnection(scope)
  if (conn.id!==selected.connection_id) return false
  const access = await token(scope,conn)
  const path = 'calendars/'+encodeURIComponent(selected.calendar_id)+'/events'
  const eventId = calendarEventId(issue)
  const confirm = async (item: EventItem | null) => {
    const link = calendarEventLink(item?.htmlLink)
    if (item?.id!==eventId || item.extendedProperties?.private?.replovaGrant!==selected.id || item.status==='cancelled' || !link ||
        Date.parse(item.start?.dateTime||'')!==Date.parse(run.start_at) || Date.parse(item.end?.dateTime||'')!==Date.parse(run.end_at)) return false
    checked(await admin.from('context_calendar_deliveries').update({status:'confirmed',provider_link:link}).eq('issue_id',issue))
    return true
  }
  const reconcile = async () => {
    const found = await api(path+'/'+eventId,access)
    return found.ok && await confirm(await found.json())
  }
  if (['sending','uncertain'].includes(run.status)) return reconcile().catch(()=>false)
  if ((await verifyCalendar(access,selected.calendar_id))?.timezone!==selected.timezone) return false
  const claim = await admin.rpc('context_calendar_claim',{w:workspace.id,actor:user.id,site,issue})
  if (claim.error?.message==='Connector source changed' || !checked(claim)) return false
  let status = 'uncertain'
  try {
    const response = await api(path,access,{sendUpdates:'none'},{
      id:eventId,summary:task.instruction.slice(0,2000),
      start:{dateTime:run.start_at,timeZone:run.timezone},end:{dateTime:run.end_at,timeZone:run.timezone},
      extendedProperties:{private:{replovaGrant:selected.id}},reminders:{useDefault:false},
    })
    if (response.ok && await confirm(await response.json())) return true
    if (response.status===409 && await reconcile()) return true
    if ([400,401,403,404,429].includes(response.status)) status='failed'
  } catch {
    // Ambiguous outcomes can only be reconciled using the deterministic event ID.
  }
  checked(await admin.from('context_calendar_deliveries').update({status}).eq('issue_id',issue).eq('status','sending'))
  return false
}
