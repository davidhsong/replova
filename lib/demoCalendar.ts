import 'server-only'
import { DEMO_DURATION_MINUTES, DEMO_TIME_ZONE, validateDemoMeetingUrl } from './demoBooking'

type DemoEvent = {
  id?: string
  etag?: string
  status?: string
  transparency?: string
  start?: { dateTime?: string }
  end?: { dateTime?: string }
  extendedProperties?: { private?: Record<string, string> }
}

type CalendarOperation = {
  id: string
  email: string
  name: string
  company: string
  starts_at: string
  target_start: string | null
  revision: number
  action: 'create' | 'reschedule' | 'cancel'
}

export class DemoCalendarError extends Error {
  constructor(readonly phase: 'configuration' | 'oauth' | 'calendar', readonly httpStatus?: number, readonly reason?: string) {
    super('The demo calendar could not be accessed')
  }
}

async function calendarProviderFailure(response: Response, phase: 'oauth' | 'calendar') {
  const data = await response.json().catch(() => null)
  const value = typeof data?.error === 'string' ? data.error : data?.error?.errors?.[0]?.reason ?? data?.error?.status
  const known = [
    'invalid_grant', 'invalid_client', 'unauthorized_client', 'access_denied', 'invalid_scope',
    'notFound', 'forbidden', 'insufficientPermissions', 'accessNotConfigured', 'authError',
    'PERMISSION_DENIED', 'NOT_FOUND', 'UNAUTHENTICATED', 'INVALID_ARGUMENT',
    'invalid', 'required', 'badRequest', 'rateLimitExceeded', 'duplicate',
  ]
  return new DemoCalendarError(phase, response.status, known.includes(value) ? value : undefined)
}

function requiredCalendarSettings() {
  const calendar = process.env.DEMO_CALENDAR_ID?.trim()
  const client = process.env.DEMO_CALENDAR_CLIENT_ID?.trim()
  const secret = process.env.DEMO_CALENDAR_CLIENT_SECRET
  const refresh = process.env.DEMO_CALENDAR_REFRESH_TOKEN
  return calendar && !calendar.includes('://') && client && secret && refresh ? { calendar, client, secret, refresh } : null
}

export function demoCalendarConfigured() {
  return !!requiredCalendarSettings()
}

async function calendarClient() {
  const settings = requiredCalendarSettings()
  if (!settings) throw new DemoCalendarError('configuration')
  const credentials = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'refresh_token', client_id: settings.client, client_secret: settings.secret, refresh_token: settings.refresh,
    }),
    cache: 'no-store', signal: AbortSignal.timeout(8000),
  })
  if (!credentials.ok) throw await calendarProviderFailure(credentials, 'oauth')
  const { access_token: token } = await credentials.json()
  if (typeof token !== 'string' || !token) throw new DemoCalendarError('oauth')
  const base = 'https://www.googleapis.com/calendar/v3/calendars/' + encodeURIComponent(settings.calendar) + '/events'
  return (path: string, options: RequestInit = {}) => fetch(base + path, {
    ...options,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...options.headers },
    cache: 'no-store', signal: AbortSignal.timeout(8000),
  })
}

export async function verifyDemoCalendar() {
  const calendar = await calendarClient()
  const response = await calendar('?maxResults=1&fields=summary,accessRole')
  if (!response.ok) throw await calendarProviderFailure(response, 'calendar')
  const { summary, accessRole } = await response.json()
  return {
    name: typeof summary === 'string' ? summary : null,
    canEditEvents: ['owner', 'writer', 'writerWithoutPrivateAccess'].includes(accessRole),
  }
}

export async function syncDemoCalendar(operation: CalendarOperation) {
  const calendar = await calendarClient()
  const eventId = 'replova' + operation.id.replaceAll('-', '')
  const path = '/' + eventId
  const current = await calendar(path)
  const missing = current.status === 404 || current.status === 410
  if (!missing && !current.ok) throw await calendarProviderFailure(current, 'calendar')
  const event: DemoEvent | null = missing ? null : await current.json()
  const previous = event?.extendedProperties?.private
  const isCancelled = !event || event.status === 'cancelled'
  if (operation.action === 'cancel' && isCancelled) return 'complete'
  const revision = String(operation.revision + 1)
  const start = operation.target_start
  const startMs = start ? Date.parse(start) : NaN
  const end = start ? new Date(startMs + DEMO_DURATION_MINUTES * 60000).toISOString() : null
  if (event && !isCancelled && previous?.replovaBooking === operation.id && previous.replovaRevision === revision &&
    start && Date.parse(event.start?.dateTime ?? '') === startMs &&
    Date.parse(event.end?.dateTime ?? '') === Date.parse(end ?? '')) return 'complete'

  if (operation.action === 'create' && !missing) throw new Error('Calendar event identity needs reconciliation')
  if (operation.action !== 'create' && (isCancelled || previous?.replovaBooking !== operation.id ||
      previous.replovaRevision !== String(operation.revision) ||
      Date.parse(event?.start?.dateTime ?? '') !== Date.parse(operation.starts_at)))
    throw new Error('Calendar event changed externally')

  // Check the dedicated organizer calendar before creating or moving an event.
  if (start && end) {
    if (startMs <= Date.now()) return 'conflict'
    const search = new URLSearchParams({
      timeMin: new Date(start).toISOString(), timeMax: end, singleEvents: 'true', showDeleted: 'false', maxResults: '250',
      fields: 'items(id,status,transparency),nextPageToken',
    })
    const busy = await calendar('?' + search)
    if (!busy.ok) throw await calendarProviderFailure(busy, 'calendar')
    const data = await busy.json() as { items?: DemoEvent[]; nextPageToken?: string }
    if (data.nextPageToken || data.items?.some(item => item.id !== eventId && item.status !== 'cancelled' && item.transparency !== 'transparent'))
      return 'conflict'
  }

  const update = '?sendUpdates=all'
  const meeting = validateDemoMeetingUrl(process.env.DEMO_MEETING_URL?.trim())
  const payload = {
    ...(operation.action === 'create' ? {
      id: eventId, summary: 'Replova demo', attendees: [{ email: operation.email, displayName: operation.name }],
      description: ['Replova walkthrough', operation.company, meeting].filter(Boolean).join('\n'),
      ...(meeting ? { location: meeting } : {}),
    } : {}),
    start: { dateTime: start, timeZone: DEMO_TIME_ZONE }, end: { dateTime: end, timeZone: DEMO_TIME_ZONE },
    extendedProperties: { private: { ...previous, replovaBooking: operation.id, replovaRevision: revision } },
  }
  const headers = event?.etag ? { 'If-Match': event.etag } : undefined
  const result = operation.action === 'cancel' ? await calendar(path + update, { method: 'DELETE', headers }) :
    await calendar((operation.action === 'create' ? '' : path) + update, {
      method: operation.action === 'create' ? 'POST' : 'PATCH', headers, body: JSON.stringify(payload),
    })
  if (operation.action === 'cancel' && [404, 410].includes(result.status)) return 'complete'
  if (!result.ok) throw await calendarProviderFailure(result, 'calendar')
  return 'complete'
}
