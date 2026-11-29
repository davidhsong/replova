import { flowKey, type LeafCounts } from './flow'
import { isUuid } from '@/lib/playbook'
import { checked, pilotContext } from './access'
import { isoDay, localDay } from './workflow'
export type Query = Record<string, string | undefined>
type Feedback = {
  id: string
  rating: number
  comment: string
  placement: string | null
  created_at: string
  urgent: boolean
  themes: { name: string; excerpt: string }[]
  analysis_status: string
  sentiment: string | null
}
type Period = {
  leaves: LeafCounts
  total: number
  matches: number
  category: string | null
  related: { id: string; theme: string; quarter: string; category: string | null }[]
  ranked: { category: string; theme: string; urgent: number; n: number }[]
  rows: Feedback[]
}
type Context = Awaited<ReturnType<typeof pilotContext>>
export function reportDates(zone: string, q: Query) {
  const end = isoDay(q.end) ? q.end : localDay(zone)
  const days = q.range === '7' ? 7 : q.range === '90' ? 90 : 30
  const start =
    q.range === 'all'
      ? ''
      : isoDay(q.start)
        ? q.start
        : new Date(Date.parse(end) - (days - 1) * 86400000).toISOString().slice(0, 10)
  return { start, end }
}
export async function placementData(
  admin: Context['admin'],
  location: { id: string; pilot_timezone: string },
  q: Query,
) {
  const { start, end } = reportDates(location.pilot_timezone, q)
  return checked(
    await admin.rpc('tap_placement_report', {
      p_location: location.id,
      p_start: start || null,
      p_end: end,
    }),
  ) as import('./placements').Contribution[]
}
export async function period(
  ctx: { admin: Context['admin']; location: { id: string; pilot_timezone: string } | undefined },
  q: Query,
) {
  const l = ctx.location!
  const { start, end } = reportDates(l.pilot_timezone, q)
  const page = Math.max(0, Math.min(100000, parseInt(q.page ?? '0') || 0))
  const data: Period = checked(
    await ctx.admin.rpc('tap_flow_period', {
      p_location: l.id,
      p_start: start || null,
      p_end: end,
      p_source: isUuid(q.source) ? q.source : null,
      p_rating: /^[1-5]$/.test(q.rating ?? '') ? Number(q.rating) : null,
      p_test: q.test === '1',
      p_theme: q.theme || null,
      p_page: page,
      p_flow: flowKey(q.flow),
      p_entry: isUuid(q.entry) ? q.entry : null,
    }),
  )
  return { data, start, end, page }
}
export function filterUrl(q: Query, changes: Query = {}) {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries({ ...q, ...changes })) if (v) params.set(k, v)
  return '/dashboard/feedback?' + params
}
