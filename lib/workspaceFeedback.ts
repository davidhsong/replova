import 'server-only'

import { notFound } from 'next/navigation'
import { getPlanLimits } from '@/lib/planLimits'
import { isUuid } from '@/lib/playbook'
import { checked, pilotContext } from '@/lib/pilot/access'
import { isoDay, localDay } from '@/lib/pilot/workflow'
import type { Query } from '@/lib/pilot/feedback'

export type Device = {
  id: string; location_id: string; name: string | null; type: string | null;
  placement: string | null; location: string; zone: string; last_at: string | null; n: number; prior: number;
}
export type Topic = { key: string; name: string; praise: number; concern: number; prior: number }
export type Day = { day: string; n: number; high: number; mid: number; low: number; points: number }
export type Summary = {
  days: Day[]; topics: Topic[]; devices: Device[];
  series: { placard_id: string; day: string; n: number }[]; urgent: { id: string; day: string }[];
}
export type FeedbackRow = {
  id: string; location_id: string; placard_id: string | null; rating: number; comment: string; location: string;
  source?: 'nfc' | 'yelp'; original_review_date?: string | null; partial_transcription?: boolean;
  demo_device_name?: string | null; imported_at?: string | null;
  placement: string | null; device_name: string | null; created_at: string; zone: string;
  general_theme?: string | null;
  analysis_status: 'ready' | 'working' | 'failed' | 'pending'; reviewed_at: string | null;
  topics_corrected_at: string | null; urgent: boolean; sentiment: string | null; analysis_summary: string | null; attempts: number;
  analysis_started_at: string | null; analysis_finished_at: string | null;
  themes: { name: string; key: string; excerpt?: string; polarity?: 'praise' | 'concern' }[];
}
export type FeedbackPage = { total: number; written: number; rows: FeedbackRow[] }
export type InboxFacet = { location_id: string; category: string; names: string[]; concerns: number }
export const pageSize = 6
export const dayMs = 86400000

export function dashboardUrl(path: string, query: Query, changes: Query = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries({ ...query, ...changes })) if (value) params.set(key, value)
  return path + (params.size ? '?' + params : '')
}

export function shiftDay(day: string, offset: number) {
  return new Date(Date.parse(day) + offset * dayMs).toISOString().slice(0, 10)
}

export async function workspaceScope(q: Query, verified?: Awaited<ReturnType<typeof pilotContext>>, allowLongRange = false) {
  const ctx = verified ?? await pilotContext()
  const locations = ctx.locations.filter(location => location.workspace_id === ctx.workspace.id)
  const location = q.location === 'all' ? null : q.location ? locations.find(l => l.id === q.location) : ctx.location
  if (q.location && q.location !== 'all' && !location) notFound()
  const ids = location ? [location.id] : locations.map(l => l.id)
  if (q.range === 'all') q = { ...q, start: undefined, end: undefined }
  const end = isoDay(q.end) ? q.end : localDay(location?.pilot_timezone ?? ctx.location?.pilot_timezone ?? 'UTC')
  const range = q.range === '30' ? 30 : q.range === '90' ? 90 : q.range === '365' ? 365 : 7
  const earliest = q.range === 'all' && ids.length ? checked(await ctx.admin.from('tap_feedback')
    .select('created_at').in('location_id', ids).eq('is_test', false)
    .order('created_at').limit(1).maybeSingle()) : null
  // Include the first response's date even when locations span time zones.
  const start = earliest ? shiftDay(new Date(earliest.created_at).toISOString().slice(0, 10), -1)
    : isoDay(q.start) && q.start <= end && (allowLongRange || Date.parse(end) - Date.parse(q.start) < 366 * dayMs)
    ? q.start : shiftDay(end, 1 - range)
  const days = Math.round((Date.parse(end) - Date.parse(start)) / dayMs) + 1
  const query = { location: location?.id ?? 'all', range: q.range, start: q.start, end: q.end }
  return { ...ctx, location, locations, ids, start, end, days, query, q }
}

export type WorkspaceScope = Awaited<ReturnType<typeof workspaceScope>>

export function feedbackScope(query: Query) {
  const range = query.range ?? (query.start || query.end ? 'custom' : 'all')
  return workspaceScope(range === 'all' ? { ...query, range, start: undefined, end: undefined } : { ...query, range }, undefined, true)
}

export async function workspaceThemeTimelines(scope: WorkspaceScope, themes: string[]) {
  if (!scope.ids.length || !themes.length) return []
  return (checked(await scope.admin.rpc('dashboard_theme_timelines', {
    p_locations: scope.ids, p_start: scope.start, p_end: scope.end, p_themes: themes,
  })) ?? []) as { theme: string; day: string; n: number }[]
}
export async function workspaceSummary(scope: WorkspaceScope, devices = false) {
  const { admin, ids, start, end, q } = scope
  if (!ids.length) return { days: [], topics: [], devices: [], series: [], urgent: [] } satisfies Summary
  return checked(await admin.rpc('dashboard_summary', {
    p_locations: ids, p_start: start, p_end: end, p_devices: devices,
    p_device: devices && isUuid(q.source) ? q.source : null,
    p_type: devices && ['Dot', 'Tap'].includes(q.type ?? '') ? q.type : null,
    p_activity: devices && ['active', 'quiet'].includes(q.activity ?? '') ? q.activity : null,
  })) as Summary
}

export async function workspaceDevices(scope: WorkspaceScope) {
  if (!scope.ids.length) return []
  return checked(await scope.admin.from('tap_placards').select('id,device_name,placement,revoked_at')
    .in('location_id',scope.ids).order('device_name').order('id'))
}

export async function inboxFacets(scope: WorkspaceScope) {
  const result: InboxFacet[] = []
  if (!scope.ids.length) return result
  const batch = 500
  for (let offset = 0; ; offset += batch) {
    const rows = checked(await scope.admin.rpc('feedback_inbox_topics', {
      p_locations: scope.ids, p_start: scope.start, p_end: scope.end,
    }).order('location_id').order('category').range(offset, offset + batch - 1)) as InboxFacet[]
    result.push(...rows)
    if (rows.length < batch) return result
  }
}

export async function feedbackPage(scope: WorkspaceScope, offset = 0, limit = pageSize, includeMixedMentions = false) {
  const { admin, ids, start, end, q } = scope
  if (!ids.length) return { total: 0, written: 0, rows: [] } satisfies FeedbackPage
  const employee = isUuid(q.employee) ? q.employee : null
  return checked(await admin.rpc('feedback_inbox_page', {
    p_locations: ids, p_start: q.range === 'all' ? null : start, p_end: end,
    p_device: isUuid(q.source) ? q.source : null,
    p_rating: /^[1-5]$/.test(q.rating ?? '') ? Number(q.rating) : null,
    p_theme: q.theme?.slice(0, 100) || null,
    p_polarity: q.polarity === 'praise' || q.polarity === 'concern' ? q.polarity : null,
    p_search: q.search?.trim().slice(0, 200) || null, p_written: q.written === '1',
    p_review: ['reviewed', 'pending'].includes(q.review ?? '') ? q.review : null,
    p_sort: q.sort ?? 'newest', p_offset: offset, p_limit: limit,
    p_entry: isUuid(q.entry) ? q.entry : null,
    p_employee: employee,
    p_include_mixed_mentions: includeMixedMentions,
    p_processing: ['ready','working','pending','failed'].includes(q.processing ?? '') ? q.processing : null,
    p_sentiment: getPlanLimits(scope.account.plan).sentiment && ['positive','neutral','negative','mixed'].includes(q.sentiment ?? '') ? q.sentiment : null,
    p_topic: q.topic?.slice(0,80) || null, p_issue: q.issue?.slice(0,100) || null,
  })) as FeedbackPage
}

export function dateLabel(value: string, zone = 'UTC') {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: zone })
    .format(new Date(value))
}
export function dateSpan(start: string, end: string) {
  const startYear = start.slice(0, 4)
  const endYear = end.slice(0, 4)
  const first = dateLabel(start) + (startYear === endYear ? '' : ', ' + startYear)
  return first + ' – ' + dateLabel(end) + ', ' + endYear
}
export const share = (n: number, total: number) => total ? n * 100 / total : 0
export const percent = (n: number) => n.toFixed(1) + '%'
export function signed(value: number, digits = 0) {
  const rounded = Number(value.toFixed(digits))
  return (rounded > 0 ? '+' : '') + rounded.toFixed(digits)
}
