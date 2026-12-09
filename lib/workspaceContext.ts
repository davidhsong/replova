import 'server-only'
import type { Source } from './assistantTypes'
import { validCitation, type Citation, type Inspection } from './citations'
import { checkDriveRows, driveConfigured, type ContextAdmin, type ContextRow } from './contextDrive'
import { matchingPassage, searchTerms } from './contextConnectorText'
import { checked } from './pilot/access'
import { slackConfigured, slackPermalink } from './dashboardSlack'
import { contextProviderAccess, contextProviderEnabled } from './contextRelease'
import { calendarConfigured, calendarSelection } from './contextCalendar'
import { calendarEventLink } from './calendarEvent'

type Reader = { admin: ContextAdmin; workspace: { id: string; name: string }; account: { auth_user_id: string | null; owner_email: string } }
export function gmailConfigured() {
  return !!(contextProviderEnabled('gmail') && process.env.CONTEXT_GMAIL_CLIENT_ID && process.env.CONTEXT_GMAIL_SERVICE_ACCOUNT)
}
export async function connectorExternalLink(admin: ContextAdmin, row: ContextRow) {
  if (row.provider === 'upload') return null
  if (row.provider === 'slack') return slackPermalink(admin, row)
  if (row.provider === 'calendar') return calendarEventLink(row.resource_key)
  return row.provider === 'drive'
    ? 'https://docs.google.com/document/d/' + encodeURIComponent(row.external_id) + '/edit' +
      (row.resource_key ? '?' + new URLSearchParams({ resourcekey: row.resource_key }) : '')
    : 'https://mail.google.com/mail/u/?' + new URLSearchParams({ authuser: row.origin || '' }) +
      '#all/' + encodeURIComponent(row.external_id)
}
export function contextLink(ref: Citation) {
  return '/api/dashboard/connections/context?' + new URLSearchParams({
    workspace: ref.workspace!, source: ref.id, revision: ref.digest!,
  })
}
async function providerAccess({ admin, workspace, account }: Reader) {
  const owner = { id: account.auth_user_id, email: account.owner_email }
  const [drive,gmail] = await Promise.all([
    contextProviderAccess(admin, workspace.id, owner, 'drive'),
    contextProviderAccess(admin, workspace.id, owner, 'gmail'),
  ])
  return { drive, gmail, slack: slackConfigured(workspace.id), calendar: calendarConfigured(workspace.id), upload: true }
}

export async function contextSettings(reader: Reader) {
  const { admin, workspace: { id: workspace } } = reader
  const {drive,gmail} = await providerAccess(reader)
  const [connection, sources, slackRecords, calendarRecords, documents] = await Promise.all([
    drive ? admin.from('context_drive_connections').select('email,expired').eq('workspace_id', workspace).maybeSingle().then(checked) : null,
    drive || gmail ? admin.from('context_sources').select('id,provider,title,origin,sender,status,original_date,synced_at')
      .eq('workspace_id', workspace).in('provider',['drive','gmail']).order('title').limit(550).then(checked) : [],
    slackConfigured(workspace) ? admin.from('context_sources').select('id,title,slack_grant').eq('workspace_id', workspace)
      .eq('provider','slack').eq('status','ready').limit(500).then(checked) : [],
    calendarConfigured(workspace) ? admin.from('context_sources').select('id,title,calendar_grant').eq('workspace_id',workspace)
      .eq('provider','calendar').eq('status','ready').limit(50).then(checked) : [],
    admin.from('context_sources').select('id,title,digest,synced_at').eq('workspace_id',workspace)
      .eq('provider','upload').eq('status','ready').order('synced_at',{ascending:false}).limit(40).then(checked),
  ])
  const docs = drive ? sources?.filter(s => s.provider === 'drive') ?? [] : []
  const mail = gmail ? sources?.filter(s => s.provider === 'gmail') ?? [] : []
  return {
    slackRecords: slackRecords ?? [],
    calendarRecords: calendarRecords ?? [],
    documents: (documents ?? []).map(row => ({id:row.id,title:row.title,syncedAt:row.synced_at,
      href:contextLink({type:'connector',workspace,id:row.id,digest:row.digest})})),
    drive: { status: connection ? connection.expired ? 'Error' : 'Connected' : drive && driveConfigured() ? 'Disconnected' : 'Unavailable',
      configured: drive && driveConfigured(), email: connection?.email, records: docs, sources: [],
      sync: Math.max(0, ...docs.map(doc => Date.parse(doc.synced_at || '') || 0)) },
    gmail: { status: mail.length ? 'Connected' : gmail && gmailConfigured() ? 'Disconnected' : 'Unavailable',
      configured: gmail && gmailConfigured(), records: mail, sources: [], sync: null },
  }
}

export async function checkConnectorRows(admin: ContextAdmin, workspace: string, rows: ContextRow[], verifyDrive = true) {
  const driveAndMail = rows.filter(row => row.provider === 'drive' || row.provider === 'gmail')
  const verified = verifyDrive ? await checkDriveRows(admin, workspace, driveAndMail) : driveAndMail
  const grants = rows.flatMap(row => row.slack_grant ? [row.slack_grant] : [])
  const [calendar, selected] = await Promise.all([
    rows.some(row => row.calendar_grant) ? calendarSelection(admin,workspace) : null,
    grants.length && slackConfigured(workspace) ? admin.from('dashboard_slack_sources').select('version,restaurants!inner(active,workspace_id)')
    .eq('workspace_id', workspace).eq('restaurants.workspace_id',workspace).eq('restaurants.active',true)
    .eq('team_id', process.env.CONTEXT_SLACK_TEST_TEAM!).eq('channel_id', process.env.CONTEXT_SLACK_TEST_CHANNEL!)
    .eq('sync_error',false).in('version', grants).then(checked) : [],
  ])
  const available = new Set([...verified.map(row => row.id), ...rows.filter(row=>row.provider==='upload').map(row=>row.id),
    ...rows.filter(row => selected?.some(grant => grant.version === row.slack_grant) ||
      (row.calendar_grant && calendar?.id === row.calendar_grant && calendar.synced_at)).map(row => row.id)])
  return rows.filter(row => available.has(row.id))
}

export async function retrieveContext(owner: Reader, question: string, issue?: { slackGrant?: string }): Promise<Source[]> {
  const terms = searchTerms(question)
  if (!terms.length || !owner.account.auth_user_id) return []
  const access = await providerAccess(owner)
  const providers = Object.entries(access).flatMap(([provider,enabled])=>enabled?[provider]:[])
  if (!providers.length) return []
  const rows = checked(await owner.admin.rpc('context_search', {
    w: owner.workspace.id, actor: owner.account.auth_user_id, terms, providers,
  })) as ContextRow[]
  if (!rows.some(row=>row.provider==='upload') && /\b(?:summari[sz]e|overview|outline)\b/i.test(question) &&
    /\b(?:uploaded document|uploaded file|my document|my file|my pdf|this document|this file|this pdf)\b/i.test(question)) {
    const uploads=checked(await owner.admin.from('context_sources').select('*').eq('workspace_id',owner.workspace.id)
      .eq('provider','upload').eq('status','ready').limit(2).returns<ContextRow[]>()) ?? []
    if(uploads.length===1)rows.unshift(uploads[0])
  }
  const live = await checkConnectorRows(owner.admin, owner.workspace.id, rows.filter(row => access[row.provider] &&
    (!issue || row.provider !== 'slack' || row.slack_grant === issue.slackGrant)))
  return live.map(row => {
    const citation: Citation = { type: 'connector', id: row.id, workspace: owner.workspace.id, digest: row.digest! }
    const passage = row.provider==='upload' ? documentPassage(row.body||'',row.title,question,terms) : matchingPassage(row.body || '', terms)
    return { kind: 'Connector', connectorProvider:row.provider, label: row.title, href: contextLink(citation), citation, detail: passage, passage,
      retrievedAt: row.synced_at || undefined }
  })
}

export async function inspectContext(owner: Reader, refs: Citation[], verifyGoogle = true): Promise<(Inspection | null)[]> {
  if (!refs.length) return []
  const matching = refs.filter(r => r.workspace === owner.workspace.id && r.digest)
  if (!matching.length) return refs.map(() => null)
  const rows = checked(await owner.admin.from('context_sources').select('*').eq('workspace_id', owner.workspace.id)
    .eq('status', 'ready').in('id', [...new Set(matching.map(r => r.id))]).returns<ContextRow[]>()) ?? []
  const access = await providerAccess(owner)
  const live = await checkConnectorRows(owner.admin, owner.workspace.id, rows.filter(row=>access[row.provider]), verifyGoogle)
  const map = new Map(live.map(row => [row.id, row]))
  return refs.map(ref => {
    const row = matching.includes(ref) && map.get(ref.id)
    if (!row || row.digest !== ref.digest) return null
    return {
      title: row.title, body: row.body || '', original: contextLink(ref), digest: row.digest!, site: null,
      stamp: row.synced_at, workspace: owner.workspace.id, workspaceName: owner.workspace.name, locationName: 'Workspace',
      metadata: { Provider: { drive: 'Google Drive', gmail: 'Gmail', slack: 'Slack', calendar: 'Google Calendar', upload: 'Uploaded document' }[row.provider], 'External ID': row.external_id,
        Revision: row.revision, 'Last synced': row.synced_at, 'Message source': row.sender },
    }
  })
}

function documentPassage(body:string,title:string,question:string,terms:string[]) {
  const name=title.toLowerCase().replace(/\.(?:pdf|txt)$/,'')
  if (/\b(?:summari[sz]e|overview|outline|main points)\b/i.test(question) &&
    (/\b(?:document|pdf|upload|file)\b/i.test(question)||name.length>2&&question.toLowerCase().includes(name))) {
    // Preserve coverage from the start, middle, and end when the whole text exceeds the answer budget.
    if (body.length<=18_000) return body
    const window=5_000
    return [
      body.slice(0,window),
      matchingPassage(body.slice(window,-window),terms,window),
      body.slice(-window),
    ].join('\n\n[… additional indexed text …]\n\n')
  }
  return matchingPassage(body,terms,2_400)
}

export function contextDependencies(value: unknown): Citation[] {
  return Array.isArray(value) ? value.slice(0, 100).filter(ref => validCitation(ref) && ref.type === 'connector') : []
}

export async function unavailableContext(owner: Reader, dependencies: Citation[][]) {
  const unique = new Map<string, Citation>()
  for (const refs of dependencies)
    for (const ref of refs) unique.set(JSON.stringify(ref), ref)
  const keys = [...unique.keys()]
  const invalid = new Set<string>()
  for (let start = 0; start < keys.length; start += 100) {
    const batch = keys.slice(start, start + 100)
    const records = await inspectContext(owner, batch.map(key => unique.get(key)!))
    batch.forEach((key, i) => { if (!records[i]) invalid.add(key) })
  }
  return (refs: Citation[]) => refs.some(ref => invalid.has(JSON.stringify(ref)))
}
