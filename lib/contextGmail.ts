import 'server-only'
import { OAuth2Client } from 'google-auth-library'
import { BASE_URL } from './baseUrl'
import { checked } from './pilot/access'
import { getSupabaseAdmin } from './supabase'
import { contextNonce, hashContext } from './contextDrive'
import { externalId, gmailText, textLimit } from './contextConnectorText'
import { gmailConfigured } from './workspaceContext'
import { isUuid } from './playbook'
import { contextProviderAccess } from './contextRelease'

const auth = new OAuth2Client()
const endpoint = (step: string) => new URL('/api/connectors/gmail/' + step, BASE_URL).href
const emailScope = 'https://www.googleapis.com/auth/userinfo.email'
const messageScope = 'https://www.googleapis.com/auth/gmail.addons.current.message.action'
const stagingDatabase = 'https://yhoblsunpmheyoqtdlvu.supabase.co'
type Event = {
  commonEventObject?: {hostApp?: string; parameters?: {consent?: string}; formInputs?: {workspace?: {stringInputs?: {value?: string[]}}}}
  authorizationEventObject?: {systemIdToken?: string; userIdToken?: string; userOAuthToken?: string; authorizedScopes?: string[]}
  gmail?: { messageId?: string; accessToken?: string }
}
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const text = (message: string) => ({ textParagraph: { text: escape(message) } })
const button = (label: string, step: string, consent?: string) => ({ buttonList: { buttons: [{
  text: label, onClick: { action: { function: endpoint(step), ...(consent ? { parameters: [{ key: 'consent', value: consent }] } : {}) } },
}] } })
function renderCard(title: string, widgets: unknown[]) {
  const header = { title, ...(title === 'Replova' ? {} : { subtitle: 'Replova' }),
    imageUrl: new URL('/brand/icon-192.png', BASE_URL).href, imageAltText: 'Replova' }
  const action = { navigations: [{ pushCard: { header, sections: [{ widgets }] } }] }
  return { action }
}
const notification = (message: string) => buttonResponse({ action: { notification: { text: message } } })
const respond = (value: unknown) => Response.json(value, { headers: { 'Cache-Control': 'no-store' } })
const buttonResponse = (renderActions: { action: object }) => respond({ renderActions })
const buttonCard = (title: string, widgets: unknown[]) => buttonResponse(renderCard(title, widgets))

function gmailStagingWorkspace(email: string) {
  if (BASE_URL !== process.env.CONTEXT_GMAIL_STAGING_ORIGIN ||
      process.env.NEXT_PUBLIC_SUPABASE_URL !== stagingDatabase) return null
  // A staging tester can submit a snapshot to one workspace. This grants no account or read access.
  const [tester, workspace, extra] = (process.env.CONTEXT_GMAIL_STAGING_SHARE || '').split(',')
  return email === tester && isUuid(workspace) && extra === undefined ? workspace : null
}

export async function gmailAddon(step: string, event: Event, bearer: string | null) {
  if (!gmailConfigured() || !['open', 'choose', 'share'].includes(step))
    return new Response(null, { status: 404 })
  const { authorizationEventObject: credentials, gmail, commonEventObject: common } = event
  const systemId = bearer?.match(/^Bearer (\S+)$/i)?.[1] || credentials?.systemIdToken
  if (common?.hostApp !== 'GMAIL' || !systemId)
    return new Response(null, { status: 401 })
  const identity = await Promise.all([
    auth.verifyIdToken({ idToken: systemId, audience: endpoint(step) }),
    credentials?.userIdToken
      ? auth.verifyIdToken({ idToken: credentials.userIdToken, audience: process.env.CONTEXT_GMAIL_CLIENT_ID! })
      : null,
  ]).catch(() => null)
  const service = identity?.[0]?.getPayload(), user = identity?.[1]?.getPayload()
  if (!service?.email_verified || service.email !== process.env.CONTEXT_GMAIL_SERVICE_ACCOUNT)
    return new Response(null, { status: 403 })
  const needed = step === 'open' ? [emailScope] : [emailScope, messageScope]
  if (!credentials?.userIdToken || (Array.isArray(credentials.authorizedScopes) &&
      needed.some(scope => !credentials.authorizedScopes?.includes(scope))))
    return respond({ requesting_google_scopes: { scopes: needed } })
  if (!user?.email_verified || !user.email || !user.sub || (!user.hd && !/@gmail\.com$/i.test(user.email)))
    return new Response(null, { status: 403 })
  const message = gmail?.messageId || ''
  if (step === 'open') {
    const markup = renderCard('Replova', [text('Share the current message as a workspace snapshot.'), button('Add to Replova', 'choose')])
    console.info(JSON.stringify({ event: 'gmail_addon_open', responseFields: Object.keys(markup) }))
    return respond(markup)
  }
  if (!/^(?:msg-[af]:)?[A-Za-z0-9_-]{1,250}$/.test(message)) return buttonCard('Replova', [text('Open a Gmail message to share it.')])

  try {
    return await gmailMessageAction(step, { email: user.email, sub: user.sub }, credentials, gmail, common, message)
  } catch {
    console.warn(JSON.stringify({ event: 'gmail_addon_error', step }))
    return notification('Replova could not complete this request. Reopen the message and try again.')
  }
}

async function gmailMessageAction(step: string, user: { email: string; sub: string },
  credentials: NonNullable<Event['authorizationEventObject']>, gmail: Event['gmail'],
  common: NonNullable<Event['commonEventObject']>, message: string) {
  const admin = getSupabaseAdmin()
  const email = user.email.toLowerCase()
  const target = gmailStagingWorkspace(email)
  const delegated = target ? checked(await admin.from('business_workspaces').select('id,name,account_id')
    .eq('id', target).eq('status', 'active').maybeSingle()) : null
  if (target && !delegated) return notification('The staging workspace is unavailable.')
  const accountQuery = admin.from('accounts').select('id,auth_user_id,owner_email')
  const account = checked(await (delegated ? accountQuery.eq('id', delegated.account_id) : accountQuery.eq('owner_email', email)).maybeSingle())
  if (!account?.auth_user_id) return buttonCard('Replova', [text('Sign into Replova with this verified Gmail address and create a workspace first.')])
  const verified = await admin.auth.admin.getUserById(account.auth_user_id)
  if (verified.error || !verified.data.user?.email_confirmed_at || verified.data.user.email?.toLowerCase() !== account.owner_email.toLowerCase())
    return notification('A verified Replova workspace owner is required.')
  const candidates = delegated ? [delegated] : checked(await admin.from('business_workspaces').select('id,name').eq('account_id', account.id)
    .eq('status', 'active').order('name').limit(100)) ?? []
  const access = await Promise.all(candidates.map(space => contextProviderAccess(admin, space.id,
    { id: account.auth_user_id, email: account.owner_email }, 'gmail')))
  const spaces = candidates.filter((_, i) => access[i])
  if (!spaces.length) return notification('No active Replova workspace is available.')

  if (step === 'choose') {
    const consent = contextNonce()
    checked(await admin.from('context_consents').insert({
      digest: hashContext(consent), actor: account.auth_user_id, purpose: 'gmail', payload: { subject: user.sub, message, target },
    }))
    return buttonCard('Share this message', [
      text('The workspace owner can use this message in Ask Replova and action planning. Replova sends relevant excerpts to OpenAI when drafting an answer or instruction. Later replies need their own selection.'),
      { selectionInput: { name: 'workspace', label: 'Replova workspace', type: 'DROPDOWN',
        items: spaces.map((s, i) => ({ text: escape(s.name), value: s.id, selected: i === 0 })) } },
      button('Confirm sharing', 'share', consent),
    ])
  }
  const workspace = common.formInputs?.workspace?.stringInputs?.value?.[0]
  const consent = common.parameters?.consent || ''
  if (!isUuid(workspace) || !spaces.some(s => s.id === workspace) || !/^[A-Za-z0-9_-]{43}$/.test(consent))
    return notification('Choose a workspace and confirm again.')
  const digest = hashContext(consent)
  const grant = checked(await admin.from('context_consents').select('payload').eq('digest', digest).eq('purpose', 'gmail')
    .eq('actor', account.auth_user_id).gt('expires_at', new Date().toISOString()).maybeSingle())
  if (grant?.payload.subject !== user.sub || grant?.payload.message !== message || (grant?.payload.target ?? null) !== target)
    return notification('This confirmation expired or was used. Open the message and start again.')
  if (!gmail?.accessToken || !credentials.userOAuthToken) return notification('Reopen the message and grant Replova access.')
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/' + encodeURIComponent(message) + '?format=full', {
    headers: { Authorization: `Bearer ${credentials.userOAuthToken}`, 'X-Goog-Gmail-Access-Token': gmail.accessToken },
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(9000),
  })
  if (!res.ok) return notification('Gmail could not read this message. Reopen it and try again.')
  const item = await res.json()
  if (typeof item.id !== 'string' || !externalId.test(item.id) || (!message.includes(':') && item.id !== message) || !item.payload)
    return notification('Gmail did not return the current message.')
  const title = (item.payload.headers?.find((h: {name: string}) => h.name.toLowerCase() === 'subject')?.value || '(No subject)').slice(0, 350)
  const sender = (item.payload.headers?.find((h: {name: string}) => h.name.toLowerCase() === 'from')?.value || '').slice(0, 350)
  const date = new Date(Number(item.internalDate))
  const body = gmailText(item.payload).trim().slice(0, textLimit)
  const saved = checked(await admin.rpc('context_save_gmail', {
    w: workspace, actor: account.auth_user_id, consent: digest, subject: user.sub,
    item: { externalId: item.id, eventId: message, title, body, sender, origin: user.email, date: Number.isFinite(+date) ? date.toISOString() : null,
      revision: 'snapshot', digest: hashContext(JSON.stringify([title, sender, body])) },
  }))
  console.info(JSON.stringify({ event: 'gmail_addon_share', saved }))
  return notification(saved ? 'This message is in Selected messages in Replova.' : 'This confirmation expired. Open the message and start again.')
}
