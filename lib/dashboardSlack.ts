import 'server-only'
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto'
import type { approvedScope } from '@/lib/approvedDashboard'
import { checked } from '@/lib/pilot/access'
import { BASE_URL } from '@/lib/baseUrl'
import { contextNonce, hashContext, type ContextAdmin, type ContextRow } from './contextDrive'
import { slackBlock, slackMessages, slackReceipt, slackTimestamp } from './slackMessages'

type Scope = Awaited<ReturnType<typeof approvedScope>>
const redirectUri = new URL('/api/dashboard/connections/slack', BASE_URL).href
const scopes = ['incoming-webhook', 'channels:history', 'groups:history', 'chat:write']
const key = () => Buffer.from(process.env.DASHBOARD_CONNECTOR_ENCRYPTION_KEY || '', 'base64')

export function slackConfigured(workspace?: string) {
  const productionDatabase = process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://rxapxrlkfjpauounengo.supabase.co'
  const productionOrigin = BASE_URL === 'https://www.replova.app'
  if ((productionDatabase || productionOrigin) &&
    !(productionDatabase && productionOrigin && workspace && workspace === process.env.CONTEXT_SLACK_PILOT_WORKSPACE))
    return false
  return process.env.CONTEXT_SLACK_ENABLED === 'true' && !!process.env.SLACK_CLIENT_ID &&
    !!process.env.SLACK_CLIENT_SECRET && /^T[A-Z0-9]+$/.test(process.env.CONTEXT_SLACK_TEST_TEAM || '') &&
    /^[CG][A-Z0-9]+$/.test(process.env.CONTEXT_SLACK_TEST_CHANNEL || '') && key().length === 32
}

function encrypt(token: string, workspace: string, location: string, version: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  cipher.setAAD(Buffer.from(['slack', workspace, location, version].join(':')))
  return Buffer.concat([iv, cipher.update(token, 'utf8'), cipher.final(), cipher.getAuthTag()]).toString('base64')
}

function decrypt(value: string, workspace: string, location: string, version: string) {
  const data = Buffer.from(value, 'base64')
  const cipher = createDecipheriv('aes-256-gcm', key(), data.subarray(0, 12))
  cipher.setAAD(Buffer.from(['slack', workspace, location, version].join(':')))
  cipher.setAuthTag(data.subarray(-16))
  return Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]).toString('utf8')
}

export async function startSlack(scope: Scope, location: string) {
  if (!slackConfigured(scope.workspace.id) || !scope.ids.includes(location)) throw Error('Slack is unavailable.')
  const state = contextNonce()
  checked(await scope.admin.from('dashboard_connection_states').insert({
    digest: hashContext(state), user_id: scope.user.id, workspace_id: scope.workspace.id, location_id: location,
    expires_at: new Date(Date.now() + 600000).toISOString(),
  }))
  return { url: 'https://slack.com/oauth/v2/authorize?' + new URLSearchParams({
    client_id: process.env.SLACK_CLIENT_ID!, scope: scopes.join(','), state, redirect_uri: redirectUri,
    team: process.env.CONTEXT_SLACK_TEST_TEAM!,
  }) }
}

async function slackApi(method: string, token: string, params: Record<string, string>, payload?: object) {
  const response = await fetch('https://slack.com/api/' + method + '?' + new URLSearchParams(params), {
    method: payload ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, ...(payload && { 'Content-Type': 'application/json' }) },
    body: payload && JSON.stringify(payload),
    cache: 'no-store', signal: AbortSignal.timeout(12000),
  })
  if (response.status === 429) return { ok: false, error: 'ratelimited' }
  if (!response.ok) throw Error('Slack request outcome unavailable.')
  return response.json()
}

export async function finishSlack(scope: Scope, state: string, code: string) {
  if (!slackConfigured(scope.workspace.id) || !/^[A-Za-z0-9_-]{43}$/.test(state)) return 'error'
  const digest = hashContext(state)
  const states = scope.admin.from('dashboard_connection_states')
  const grant = checked(await (code ? states.update({ claimed_at: new Date().toISOString() }) : states.delete())
    .eq('digest', digest).is('claimed_at', null)
    .eq('workspace_id', scope.workspace.id).eq('user_id', scope.user.id).gt('expires_at', new Date().toISOString())
    .select('location_id').maybeSingle())
  if (!grant || !scope.ids.includes(grant.location_id)) return 'error'
  if (!code) return 'canceled'
  const response = await fetch('https://slack.com/api/oauth.v2.access', {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(12000),
    body: new URLSearchParams({ client_id: process.env.SLACK_CLIENT_ID!, client_secret: process.env.SLACK_CLIENT_SECRET!, code, redirect_uri: redirectUri }),
  })
  const data = await response.json()
  if (!response.ok || data.ok !== true || typeof data.access_token !== 'string' || data.token_type !== 'bot' ||
    data.team?.id !== process.env.CONTEXT_SLACK_TEST_TEAM || typeof data.team.name !== 'string' ||
    !scopes.every(scope => String(data.scope).split(',').includes(scope)) ||
    typeof data.incoming_webhook?.channel !== 'string' || data.incoming_webhook.channel_id !== process.env.CONTEXT_SLACK_TEST_CHANNEL) return 'error'
  const version = randomUUID()
  const workspace = scope.workspace.id
  const saved = checked(await scope.admin.rpc('context_slack_connect', { w: workspace, actor: scope.user.id, state_hash: digest,
    selection: { token: encrypt(data.access_token, workspace, grant.location_id, version),
      channel: data.incoming_webhook.channel_id, name: data.incoming_webhook.channel, teamName: data.team.name, team: data.team.id, version },
  }))
  if (!saved) return 'error'
  return await syncSlack(scope, grant.location_id) ? 'connected' : 'sync-error'
}

export async function syncSlack(scope: Scope, location: string) {
  if (!slackConfigured(scope.workspace.id) || !scope.ids.includes(location)) return false
  const workspace = scope.workspace.id
  const row = checked(await scope.admin.from('dashboard_slack_sources').select('token,channel_id,version')
    .eq('workspace_id', workspace).eq('location_id', location).eq('team_id', process.env.CONTEXT_SLACK_TEST_TEAM!).eq('channel_id', process.env.CONTEXT_SLACK_TEST_CHANNEL!).maybeSingle())
  if (!row) return false
  const history = await Promise.resolve().then(() => slackApi('conversations.history',
    decrypt(row.token, workspace, location, row.version), { channel: row.channel_id, limit: '15' })).catch(() => null)
  const messages = history?.ok === true && Array.isArray(history.messages) ? slackMessages(history.messages) : null
  return checked(await scope.admin.rpc('context_slack_sync', { w: workspace, actor: scope.user.id, site: location,
    grant_id: row.version, messages }))
}

export async function disconnectSlack(scope: Scope, location: string) {
  if (!scope.ids.includes(location)) return false
  return checked(await scope.admin.rpc('context_slack_disconnect', { w: scope.workspace.id, actor: scope.user.id, site: location }))
}

export async function slackPermalink(admin: ContextAdmin, row: ContextRow) {
  if (!slackConfigured(row.workspace_id) || !row.slack_grant || !slackTimestamp(row.external_id)) return null
  const selected = checked(await admin.from('dashboard_slack_sources').select('token,location_id,channel_id')
    .eq('workspace_id', row.workspace_id).eq('version', row.slack_grant).eq('sync_error', false)
    .eq('team_id', process.env.CONTEXT_SLACK_TEST_TEAM!).eq('channel_id', process.env.CONTEXT_SLACK_TEST_CHANNEL!).maybeSingle())
  if (!selected || selected.channel_id !== row.resource_key) return null
  const result = await slackApi('chat.getPermalink', decrypt(selected.token, row.workspace_id, selected.location_id, row.slack_grant),
    { channel: selected.channel_id, message_ts: row.external_id }).catch(() => null)
  if (result?.ok !== true || typeof result.permalink !== 'string') return null
  const url = URL.parse(result.permalink)
  return url?.protocol === 'https:' && url.hostname.endsWith('.slack.com') && !url.username && !url.password
    && url.pathname === '/archives/' + selected.channel_id + '/p' + row.external_id.replace('.', '') ? url.href : null
}

export async function deliverSlack(scope: Scope, location: string, id: string) {
  if (!slackConfigured(scope.workspace.id) || !scope.ids.includes(location)) return false
  const { admin, workspace, user } = scope
  const issue = checked(await admin.from('dashboard_cases').select('id').eq('id', id).eq('location_id', location).maybeSingle())
  if (!issue) return false
  const delivery = checked(await admin.from('dashboard_deliveries').select('*').eq('issue_id', id).maybeSingle())
  if (!delivery) return false
  if (delivery.status === 'confirmed') return true
  const selected = checked(await admin.from('dashboard_slack_sources').select('version,token,channel_id').eq('workspace_id', workspace.id)
    .eq('location_id', location).eq('version', delivery.grant_version).eq('channel_id', delivery.destination)
    .eq('team_id', process.env.CONTEXT_SLACK_TEST_TEAM!).eq('channel_id', process.env.CONTEXT_SLACK_TEST_CHANNEL!).maybeSingle())
  if (!selected) return false
  const confirm = async (ts: string) => !!checked(await admin.from('dashboard_deliveries').update({
    status: 'confirmed', provider_reference: ts,
  }).eq('issue_id', id).in('status', ['sending', 'uncertain', 'confirmed']).select('issue_id').maybeSingle())
  if (['uncertain', 'sending'].includes(delivery.status)) {
    if (!delivery.attempted_at) return false
    const token = decrypt(selected.token, workspace.id, location, selected.version)
    const history = await slackApi('conversations.history', token, {
      channel: selected.channel_id, limit: '15', oldest: String(Math.floor(Date.parse(delivery.attempted_at) / 1000) - 60),
    }).catch(() => null)
    const ts = slackReceipt(history, id)
    return ts ? confirm(ts) : false
  }
  const claim = await admin.rpc('context_slack_claim', { w: workspace.id, actor: user.id, site: location, issue: id })
  if (claim.error?.message === 'Connector source changed') return false
  const attempt: { token: string; channel: string; instruction: string } | undefined = checked(claim)?.[0]
  if (!attempt) return false
  let status = 'uncertain'
  try {
    const response = await slackApi('chat.postMessage', decrypt(attempt.token, workspace.id, location, delivery.grant_version), {}, {
      channel: attempt.channel, text: attempt.instruction, blocks: [slackBlock(id, attempt.instruction)],
      mrkdwn: false, parse: 'none', unfurl_links: false, unfurl_media: false,
    })
    if (response.ok === true && slackTimestamp(response.ts) && response.channel === attempt.channel) return await confirm(response.ts)
    if (['not_in_channel', 'channel_not_found', 'is_archived', 'missing_scope', 'invalid_auth', 'token_revoked', 'ratelimited'].includes(response.error)) status = 'failed'
  } catch {
    // A missing acknowledgement is reconciled through history. It never queues another post.
  }
  checked(await admin.from('dashboard_deliveries').update({ status }).eq('issue_id', id).eq('status', 'sending'))
  return false
}
