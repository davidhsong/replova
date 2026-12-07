import 'server-only'
import type { Source } from './assistantTypes'
import { validCitation, type Citation, type Inspection } from './citations'
import { checkDriveRows, driveConfigured, type ContextAdmin, type ContextRow } from './contextDrive'
import { matchingPassage, searchTerms } from './contextConnectorText'
import { checked } from './pilot/access'
import { contextProviderAccess, contextProviderEnabled } from './contextRelease'

type Reader = { admin: ContextAdmin; workspace: { id: string; name: string }; account: { auth_user_id: string | null; owner_email: string } }
export function gmailConfigured() {
  return !!(contextProviderEnabled('gmail') && process.env.CONTEXT_GMAIL_CLIENT_ID && process.env.CONTEXT_GMAIL_SERVICE_ACCOUNT)
}
export function connectorExternalLink(row: ContextRow) {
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
  return Promise.all([
    contextProviderAccess(admin, workspace.id, owner, 'drive'),
    contextProviderAccess(admin, workspace.id, owner, 'gmail'),
  ])
}

export async function contextSettings(reader: Reader) {
  const { admin, workspace: { id: workspace } } = reader
  const [drive, gmail] = await providerAccess(reader)
  const [connection, sources] = await Promise.all([
    drive ? admin.from('context_drive_connections').select('email,expired').eq('workspace_id', workspace).maybeSingle().then(checked) : null,
    drive || gmail ? admin.from('context_sources').select('id,provider,title,origin,sender,status,original_date,synced_at')
      .eq('workspace_id', workspace).order('title').limit(550).then(checked) : [],
  ])
  const docs = drive ? sources?.filter(s => s.provider === 'drive') ?? [] : []
  const mail = gmail ? sources?.filter(s => s.provider === 'gmail') ?? [] : []
  return {
    drive: { status: connection ? connection.expired ? 'Error' : 'Connected' : drive && driveConfigured() ? 'Disconnected' : 'Unavailable',
      configured: drive && driveConfigured(), email: connection?.email, records: docs, sources: [],
      sync: Math.max(0, ...docs.map(doc => Date.parse(doc.synced_at || '') || 0)) },
    gmail: { status: mail.length ? 'Connected' : gmail && gmailConfigured() ? 'Disconnected' : 'Unavailable',
      configured: gmail && gmailConfigured(), records: mail, sources: [], sync: null },
  }
}

export async function retrieveContext(owner: Reader, question: string): Promise<Source[]> {
  const terms = searchTerms(question)
  if (!terms.length || !owner.account.auth_user_id) return []
  const [drive, gmail] = await providerAccess(owner)
  if (!drive && !gmail) return []
  const rows = checked(await owner.admin.rpc('context_search', {
    w: owner.workspace.id, actor: owner.account.auth_user_id, terms,
  })) as ContextRow[]
  const live = await checkDriveRows(owner.admin, owner.workspace.id, rows.filter(row => row.provider === 'drive' ? drive : gmail))
  return live.map(row => {
    const citation: Citation = { type: 'connector', id: row.id, workspace: owner.workspace.id, digest: row.digest! }
    const passage = matchingPassage(row.body || '', terms)
    return { kind: 'Connector', label: row.title, href: contextLink(citation), citation, detail: passage, passage,
      retrievedAt: row.synced_at || undefined }
  })
}

export async function inspectContext(owner: Reader, refs: Citation[], verifyGoogle = true): Promise<(Inspection | null)[]> {
  if (!refs.length) return []
  const matching = refs.filter(r => r.workspace === owner.workspace.id && r.digest)
  if (!matching.length) return refs.map(() => null)
  const [drive, gmail] = await providerAccess(owner)
  if (!drive && !gmail) return refs.map(() => null)
  const rows = checked(await owner.admin.from('context_sources').select('*').eq('workspace_id', owner.workspace.id)
    .eq('status', 'ready').in('id', [...new Set(matching.map(r => r.id))]).returns<ContextRow[]>()) ?? []
  const allowed = rows.filter(row => row.provider === 'drive' ? drive : gmail)
  const live = verifyGoogle ? await checkDriveRows(owner.admin, owner.workspace.id, allowed) : allowed
  const map = new Map(live.map(row => [row.id, row]))
  return refs.map(ref => {
    const row = matching.includes(ref) && map.get(ref.id)
    if (!row || row.digest !== ref.digest) return null
    return {
      title: row.title, body: row.body || '', original: contextLink(ref), digest: row.digest!, site: null,
      stamp: row.synced_at, workspace: owner.workspace.id, workspaceName: owner.workspace.name, locationName: 'Workspace',
      metadata: { Provider: row.provider === 'drive' ? 'Google Drive' : 'Gmail', 'External ID': row.external_id,
        Revision: row.revision, 'Last synced': row.synced_at, 'Message source': row.sender },
    }
  })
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
