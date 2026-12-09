import 'server-only'
import { after } from 'next/server'
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { BASE_URL } from './baseUrl'
import { getSupabaseAdmin } from './supabase'
import { checked } from './pilot/access'
import { driveDocument, driveScope, externalId, textLimit } from './contextConnectorText'
import { contextProviderEnabled } from './contextRelease'

export type ContextAdmin = ReturnType<typeof getSupabaseAdmin>
export type DriveActor = { admin: ContextAdmin; workspace: { id: string }; user: { id: string } }
export type ContextRow = {
  id: string; workspace_id: string; provider: 'drive' | 'gmail' | 'slack' | 'calendar' | 'upload'; connection_id: string | null; slack_grant?: string | null; calendar_grant?: string | null
  account_subject: string; external_id: string; resource_key: string | null
  title: string; original_date: string | null; origin: string | null; sender: string | null; body: string | null
  revision: string | null; digest: string | null; status: string; synced_at: string | null
  lease: string | null
}
type Connection = {
  id: string; workspace_id: string; generation: string; google_subject: string
  email: string; expired: boolean; credential: string
}
type Selected = {id: string; resourceKey?: string}
type Metadata = { id: string; name: string; mimeType: string; version: string; modifiedTime?: string; resourceKey?: string }

const callback = () => new URL('/api/dashboard/connections/drive/callback', BASE_URL).href
export const driveSelectionCookie = 'replova-drive-selection'
export const driveSelectionPath = '/api/dashboard/connections/context'
const secretKey = () => Buffer.from(process.env.CONTEXT_DRIVE_ENCRYPTION_KEY || '', 'base64')
// Leave room for the next daily job even when today's start or a manual sync is delayed.
const refreshDelay = 20 * 60 * 60 * 1000
export const hashContext = (value: string) => createHash('sha256').update(value).digest('hex')
export const contextNonce = () => randomBytes(32).toString('base64url')

export function driveConfigured() {
  return !!(contextProviderEnabled('drive') && process.env.CONTEXT_DRIVE_CLIENT_ID && process.env.CONTEXT_DRIVE_CLIENT_SECRET && secretKey().length === 32)
}

function seal(token: string, workspace: string, subject: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', secretKey(), iv)
  cipher.setAAD(Buffer.from(JSON.stringify([workspace, subject])))
  return Buffer.concat([iv, cipher.update(token), cipher.final(), cipher.getAuthTag()]).toString('base64')
}

function unseal(conn: Connection) {
  const data = Buffer.from(conn.credential, 'base64')
  const cipher = createDecipheriv('aes-256-gcm', secretKey(), data.subarray(0, 12))
  cipher.setAAD(Buffer.from(JSON.stringify([conn.workspace_id, conn.google_subject])))
  cipher.setAuthTag(data.subarray(-16))
  return Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]).toString('utf8')
}

export class ConnectorError extends Error {}
class DriveError extends Error {
  constructor(readonly reason: 'revoked' | 'unavailable' | 'unsupported' | 'retry') {
    super(reason)
  }
}

export async function driveConnection(admin: ContextAdmin, workspace: string) {
  return checked(await admin.from('context_drive_connections').select('*').eq('workspace_id', workspace).maybeSingle<Connection>())
}

async function requestToken(values: Record<string, string>) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(7000),
    body: new URLSearchParams({
      client_id: process.env.CONTEXT_DRIVE_CLIENT_ID!, client_secret: process.env.CONTEXT_DRIVE_CLIENT_SECRET!, ...values,
    }),
  })
  const data = await res.json()
  if (!res.ok || typeof data.access_token !== 'string')
    throw new DriveError(data.error === 'invalid_grant' ? 'revoked' : 'retry')
  return data as { access_token: string; refresh_token?: string; scope?: string }
}

export async function startDrive({ admin, workspace, user }: DriveActor, selectFiles = false) {
  const conn = await driveConnection(admin, workspace.id)
  if (selectFiles && (!conn || conn.expired))
    throw new ConnectorError('Reconnect the Google account before choosing documents.')
  const state = contextNonce()
  const verifier = contextNonce()
  checked(await admin.from('context_consents').insert({
    digest: hashContext(state), workspace_id: workspace.id, actor: user.id, purpose: 'oauth',
    payload: { verifier, connection: conn?.id ?? null, generation: conn?.generation ?? null, selectFiles },
  }))
  const codeChallenge = createHash('sha256').update(verifier).digest('base64url')
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: process.env.CONTEXT_DRIVE_CLIENT_ID!, redirect_uri: callback(), response_type: 'code',
    scope: selectFiles ? driveScope : ['openid', 'email', driveScope].join(' '),
    access_type: selectFiles ? 'online' : 'offline',
    prompt: selectFiles ? 'consent' : 'consent select_account',
    state, code_challenge: codeChallenge, code_challenge_method: 'S256',
    ...(selectFiles ? { trigger_onepick: 'true', allow_multiple: 'true', mimetypes: driveDocument,
      include_granted_scopes: 'false' } : {}),
    ...(conn ? { login_hint: conn.email } : {}),
  })
}

type DriveCallback = {
  outcome: 'error' | 'cancelled' | 'connected' | 'account' | 'review' | 'picker-error' |
    'picker-cancelled' | 'picker-account' | 'picker-empty' | 'picker-unavailable' | 'picker-unsupported'
  selection?: string
  reason: string
}

export async function finishDrive(actor: DriveActor, params: URLSearchParams): Promise<DriveCallback> {
  const { admin, workspace, user } = actor
  const state = params.get('state') || ''
  if (!/^[A-Za-z0-9_-]{43}$/.test(state) || !driveConfigured())
    return { outcome: 'error', reason: 'invalid_state_or_configuration' }
  const consent = hashContext(state)
  const bound = () => admin.from('context_consents')
  if (params.get('error')) {
    const cancelled = checked(await bound().delete().eq('digest', consent)
      .eq('workspace_id', workspace.id).eq('actor', user.id).eq('purpose', 'oauth').gt('expires_at', new Date().toISOString())
      .select('payload').maybeSingle())
    const denied = cancelled && params.get('error') === 'access_denied'
    const outcome = cancelled?.payload.selectFiles ? (denied ? 'picker-cancelled' : 'picker-error') : (denied ? 'cancelled' : 'error')
    return { outcome, reason: denied ? 'access_denied' : 'oauth_callback_error' }
  }
  const grant = checked(await bound().select('payload').eq('digest', consent)
    .eq('workspace_id', workspace.id).eq('actor', user.id).eq('purpose', 'oauth').gt('expires_at', new Date().toISOString())
    .maybeSingle())
  if (!grant) return { outcome: 'error', reason: 'state_unavailable' }
  if (grant.payload.selectFiles) {
    const claimed = checked(await bound().delete().eq('digest', consent).eq('workspace_id', workspace.id)
      .eq('actor', user.id).eq('purpose', 'oauth').gt('expires_at', new Date().toISOString())
      .select('digest').maybeSingle())
    if (!claimed) return { outcome: 'picker-error', reason: 'state_already_consumed' }
    return finishDriveSelection(actor, params, grant.payload).catch(error => {
      const reason = error instanceof DriveError ? error.reason : 'selection_verification_failed'
      const outcome = reason === 'unavailable' ? 'picker-unavailable' : reason === 'unsupported' ? 'picker-unsupported' : 'picker-error'
      return { outcome, reason }
    })
  }
  const code = params.get('code')
  if (!code || code.length > 2048) return { outcome: 'error', reason: 'code_missing' }
  const token = await exchangeDriveCode(code, grant.payload.verifier).catch(() => null)
  if (!token) return { outcome: 'error', reason: 'token_exchange_failed' }
  if (!token.refresh_token || !token.scope?.split(' ').includes(driveScope))
    return { outcome: 'error', reason: 'refresh_token_or_scope_missing' }
  const res = await googleGet('https://openidconnect.googleapis.com/v1/userinfo', token.access_token)
  const profile = await res.json()
  if (profile.email_verified !== true || typeof profile.email !== 'string' || typeof profile.sub !== 'string')
    return { outcome: 'error', reason: 'google_identity_unavailable' }
  const conn = await driveConnection(admin, workspace.id)
  if (conn && conn.google_subject !== profile.sub) return { outcome: 'account', reason: 'google_account_mismatch' }
  const saved = checked(await admin.rpc('context_update_drive', {
    w: workspace.id, actor: user.id, consent,
    subject: profile.sub, address: profile.email, secret: seal(token.refresh_token, workspace.id, profile.sub),
  }))
  return saved ? { outcome: 'connected', reason: 'saved' } : { outcome: 'error', reason: 'connection_changed' }
}

function exchangeDriveCode(code: string, verifier: string) {
  return requestToken({ code, code_verifier: verifier, redirect_uri: callback(), grant_type: 'authorization_code' })
}

async function driveIdentity(token: string) {
  const response = await googleGet('https://www.googleapis.com/drive/v3/about?fields=user(permissionId)', token)
  checkFileResponse(response)
  const { user } = await response.json()
  if (typeof user?.permissionId !== 'string' || !user.permissionId) throw new DriveError('unavailable')
  return user.permissionId as string
}

async function finishDriveSelection(actor: DriveActor, params: URLSearchParams, grant: {
  connection: string; generation: string; verifier: string
}): Promise<DriveCallback> {
  const ids = params.get('picked_file_ids')
  if (!ids) return { outcome: 'picker-empty', reason: 'no_files_returned' }
  const files = parseSelection(ids.split(',').map(id => ({ id })))
  const code = params.get('code')
  if (!code || code.length > 2048) return { outcome: 'picker-error', reason: 'code_missing' }
  const { admin, workspace } = actor
  const conn = await driveConnection(admin, workspace.id)
  if (!conn || conn.expired || conn.id !== grant.connection || conn.generation !== grant.generation)
    return { outcome: 'picker-error', reason: 'connection_changed' }
  const [pickedToken, ownerToken] = await Promise.all([exchangeDriveCode(code, grant.verifier), accessToken(admin, conn)])
  if (!pickedToken.scope?.split(' ').includes(driveScope))
    return { outcome: 'picker-error', reason: 'drive_scope_missing' }
  const [connectedAccount, pickerAccount] = await Promise.all([driveIdentity(ownerToken), driveIdentity(pickedToken.access_token)])
  if (connectedAccount !== pickerAccount) return { outcome: 'picker-account', reason: 'google_account_mismatch' }
  const selection = await previewDrive(actor, conn, files, ownerToken)
  return { outcome: 'review', reason: 'selection_verified', selection }
}

async function accessToken(admin: ContextAdmin, conn: Connection) {
  if (conn.expired) throw new DriveError('revoked')
  try {
    return (await requestToken({ refresh_token: unseal(conn), grant_type: 'refresh_token' })).access_token
  } catch (error) {
    if (error instanceof DriveError && error.reason === 'revoked')
      checked(await admin.rpc('context_expire_drive', { w: conn.workspace_id, generation_id: conn.generation }))
    throw error
  }
}

async function googleGet(url: string, token: string, file?: Selected) {
  const res = await fetch(url, {
    headers: {
      Authorization: 'Bearer ' + token,
      ...(file?.resourceKey ? { 'X-Goog-Drive-Resource-Keys': file.id + '/' + file.resourceKey } : {}),
    },
    method: 'GET', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(7000),
  })
  return res
}

function checkFileResponse(res: Response) {
  if (res.ok) return
  if (res.status === 404 || res.status === 410) throw new DriveError('unavailable')
  throw new DriveError('retry')
}

async function metadata(token: string, file: Selected): Promise<Metadata> {
  const query = new URLSearchParams({ fields: 'id,name,mimeType,version,modifiedTime,trashed,isAppAuthorized,resourceKey', supportsAllDrives: 'true' })
  const res = await googleGet('https://www.googleapis.com/drive/v3/files/' + file.id + '?' + query, token, file)
  if (res.status === 403) {
    const reason = (await res.json().catch(() => null))?.error?.errors?.[0]?.reason
    if (['appNotAuthorizedToFile', 'insufficientFilePermissions', 'forbidden'].includes(reason))
      throw new DriveError('unavailable')
    throw new DriveError('retry')
  }
  checkFileResponse(res)
  const result = await res.json()
  if (result.id !== file.id || result.trashed || result.isAppAuthorized !== true) throw new DriveError('unavailable')
  if (result.mimeType !== driveDocument) throw new DriveError('unsupported')
  if (typeof result.name !== 'string' || typeof result.version !== 'string') throw new DriveError('retry')
  return result
}

function parseSelection(input: unknown): Selected[] {
  if (!Array.isArray(input) || !input.length || input.length > 20) throw new ConnectorError('Choose up to 20 Google Docs at a time.')
  const picked = new Map<string, Selected>()
  for (const item of input) {
    if (!item || typeof item.id !== 'string' || !externalId.test(item.id) ||
      (item.resourceKey != null && (typeof item.resourceKey !== 'string' || !externalId.test(item.resourceKey))))
      throw new ConnectorError('A selected document could not be verified.')
    picked.set(item.id, { id: item.id, resourceKey: item.resourceKey || undefined })
  }
  return [...picked.values()]
}

async function previewDrive({ admin, workspace, user }: DriveActor, conn: Connection, selected: Selected[], token: string) {
  const files = await Promise.all(selected.map(async file => {
    const verified = await metadata(token, file)
    return { id: verified.id, title: verified.name.slice(0, 350), resourceKey: file.resourceKey || verified.resourceKey || null }
  }))
  const consent = contextNonce()
  checked(await admin.from('context_consents').insert({
    digest: hashContext(consent), workspace_id: workspace.id, actor: user.id, purpose: 'picker',
    payload: { connection: conn.id, generation: conn.generation, files },
  }))
  return consent
}

export async function readDriveSelection({ admin, workspace, user }: DriveActor, conn: Connection, consent: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(consent)) return null
  const grant = checked(await admin.from('context_consents').select('payload').eq('digest', hashContext(consent))
    .eq('workspace_id', workspace.id).eq('actor', user.id).eq('purpose', 'picker')
    .gt('expires_at', new Date().toISOString()).maybeSingle())
  if (!grant || grant.payload.connection !== conn.id || grant.payload.generation !== conn.generation) return null
  const files = grant.payload.files as { id: string; title: string }[]
  return { consent, files: files.map(({ id, title }) => ({ id, title })) }
}

const fileFor = (row: ContextRow) => ({ id: row.external_id, resourceKey: row.resource_key || undefined })

async function onDriveFailure(admin: ContextAdmin, row: ContextRow, error: unknown, leaseCheck: boolean) {
  const reason = error instanceof DriveError ? error.reason : 'retry'
  if (reason === 'revoked') return
  if (!leaseCheck && reason === 'retry') return
  let query = admin.from('context_sources').update({
    status: reason === 'retry' ? 'failed' : reason,
    body: null, digest: null, lease: null,
    due_at: reason === 'unsupported' ? null : new Date(Date.now() + refreshDelay).toISOString(),
  }).eq('workspace_id', row.workspace_id).eq('id', row.id)
  query = leaseCheck ? query.eq('lease', row.lease!) : query.eq('digest', row.digest!)
  checked(await query)
}

async function syncSource(admin: ContextAdmin, row: ContextRow, token: Promise<string>) {
  try {
    const file = fileFor(row)
    const access = await token
    const info = await metadata(access, file)
    const next = new Date(Date.now() + refreshDelay).toISOString()
    const update = (values: Record<string, unknown>) => admin.from('context_sources').update({
      lease: null, due_at: next, ...values,
    }).eq('workspace_id', row.workspace_id).eq('id', row.id).eq('lease', row.lease!)
    if (row.status === 'ready' && info.version === row.revision) {
      checked(await update({ synced_at: new Date().toISOString() }))
      return
    }
    const url = 'https://www.googleapis.com/drive/v3/files/' + info.id + '/export?mimeType=text%2Fplain'
    const res = await googleGet(url, access, file)
    if (res.status === 403) {
      const reason = (await res.json().catch(() => null))?.error?.errors?.[0]?.reason
      if (reason === 'exportSizeLimitExceeded' || reason === 'fileNotExportable') throw new DriveError('unsupported')
      if (reason === 'appNotAuthorizedToFile' || reason === 'insufficientFilePermissions') throw new DriveError('unavailable')
      throw new DriveError('retry')
    }
    checkFileResponse(res)
    const body = (await res.text()).slice(0, textLimit).replaceAll('\0', '')
    const latest = await metadata(access, file)
    if (latest.version !== info.version) throw new DriveError('retry')
    checked(await update({
      title: info.name.slice(0, 350), original_date: info.modifiedTime ?? null, revision: info.version,
      body, digest: hashContext(JSON.stringify([info.version, body])), status: 'ready', synced_at: new Date().toISOString(),
    }))
  } catch (error) {
    await onDriveFailure(admin, row, error, true)
  }
}

export async function drainDrive(admin: ContextAdmin, workspace?: string, waves = 1) {
  if (!driveConfigured()) return
  for (let wave = 0; wave < waves; wave++) {
    const rows = checked(await admin.rpc('context_claim', { w: workspace ?? null })) as ContextRow[]
    if (!rows.length) return
    const tokens = new Map<string, Promise<string>>()
    for (const row of rows) {
      if (!tokens.has(row.workspace_id)) tokens.set(row.workspace_id, driveConnection(admin, row.workspace_id).then(conn => {
        if (!conn || conn.id !== row.connection_id) throw new DriveError('revoked')
        return accessToken(admin, conn)
      }))
    }
    await Promise.all(rows.map(row => syncSource(admin, row, tokens.get(row.workspace_id)!)))
  }
}

export async function syncDriveNow(admin: ContextAdmin, workspace: string, id?: string) {
  let query = admin.from('context_sources').update({ status: 'syncing', due_at: new Date().toISOString(), lease: null })
    .eq('workspace_id', workspace).eq('provider', 'drive')
  if (id) query = query.eq('id', id)
  checked(await query)
}

export async function checkDriveRows(admin: ContextAdmin, workspace: string, rows: ContextRow[]) {
  const drive = rows.filter(row => row.provider === 'drive')
  if (!drive.length) return rows
  const conn = driveConfigured() && await driveConnection(admin, workspace)
  if (!conn || conn.expired) return rows.filter(row => row.provider === 'gmail')
  const token = accessToken(admin, conn)
  let refreshQueued = false
  const allowed = new Set(await Promise.all(drive.map(async row => {
    if (row.connection_id !== conn.id) return null
    try {
      const info = await metadata(await token, fileFor(row))
      if (info.version === row.revision) return row.id
      const queued = checked(await admin.from('context_sources').update({
        status: 'syncing', body: null, digest: null, lease: null, due_at: new Date().toISOString(),
      }).eq('workspace_id', workspace).eq('id', row.id).eq('digest', row.digest!).select('id'))
      if (queued?.length) refreshQueued = true
    } catch (error) {
      await onDriveFailure(admin, row, error, false)
    }
    return null
  })))
  if (refreshQueued) after(() => drainDrive(admin, workspace))
  return rows.filter(row => row.provider === 'gmail' || allowed.has(row.id))
}
