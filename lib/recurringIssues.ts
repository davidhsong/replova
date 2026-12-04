import 'server-only'
import { checked } from './pilot/access'
import { getPlanLimits } from './planLimits'
import { shiftDay, type WorkspaceScope } from './workspaceFeedback'

export type Observation = {
  id: string
  at: string
  day: string
  location_id: string
  title: string
  pattern: string
  category: string
  rating: number
  urgent: boolean
  comment: string
  passage: string
}
export type IssueDay = {
  location_id: string
  day: string
  pattern: string
  title: string
  category: string
  n: number
  urgent: number
  pending: number
}
type Event = {
  id: number
  location_id: string
  pattern: string
  title: string
  category: string
  at: string
  stage: string
  plan_id: string | null
  total: number
  note: string
}
type Investigation = {
  id: string
  location_id: string
  issue_pattern: string
  issue_title: string
  issue_category: string
  title: string
  updated_at: string
}
export type Issue = {
  pattern: string
  location: string
  title: string
  category: string
  count: number
  prior: number
  total: number
  priorTotal: number
  incomplete: boolean
  urgent: number
  first: string
  last: string
  days: IssueDay[]
  volume: IssueDay[]
  events: Event[]
  investigations: Investigation[]
}
export function issueStatus(issue: Issue) {
  return issue.events[0]?.stage ?? (issue.investigations.length ? 'Under investigation' : 'Detected')
}
export function categoryLabel(key: string) {
  const text = key.replace(/^other:/, '').replaceAll('-', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
export function frequency(issue: Pick<Issue, 'total' | 'priorTotal' | 'count' | 'prior' | 'incomplete'>, compare: boolean) {
  if (!compare) return 'All-time view'
  if (Math.min(issue.total, issue.priorTotal) < 20) return 'Limited sample'
  if (issue.incomplete) return 'Analysis incomplete'
  function bounds(k: number, n: number) {
    const p = k / n,
      z = 1.96,
      denom = 1 + (z * z) / n
    const center = (p + (z * z) / (2 * n)) / denom
    const margin = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / denom
    return [center - margin, center + margin]
  }
  const [low, high] = bounds(issue.count, issue.total)
  const [oldLow, oldHigh] = bounds(issue.prior, issue.priorTotal)
  return low > oldHigh ? 'Rising' : high < oldLow ? 'Falling' : 'No clear change'
}
async function batches<T>(read: (offset: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const all: T[] = []
  for (let offset = 0; ; offset += 500) {
    const rows = checked(await read(offset)) ?? []
    all.push(...rows)
    if (rows.length < 500) return all
  }
}
export async function issueDirectory(scope: WorkspaceScope) {
  if (!scope.ids.length) return []
  const since = scope.q.range === 'all' ? scope.start : shiftDay(scope.start, -scope.days)
  const [days, events, threads] = await Promise.all([
    batches<IssueDay>((offset) =>
      scope.admin
        .rpc('recurring_issue_days', { p_locations: scope.ids, p_start: since, p_end: scope.end })
        .order('location_id')
        .order('day')
        .order('pattern')
        .range(offset, offset + 499),
    ),
    batches<Event>((offset) =>
      scope.admin
        .from('recurring_issue_events')
        .select('id,location_id,pattern,title,category,at,stage,plan_id,total,note')
        .in('location_id', scope.ids)
        .order('id', { ascending: false })
        .range(offset, offset + 499),
    ),
    getPlanLimits(scope.account.plan).sentiment
      ? batches<Investigation>((offset) =>
          scope.admin
            .from('assistant_conversations')
            .select('id,location_id,issue_pattern,issue_title,issue_category,title,updated_at')
            .eq('workspace_id', scope.workspace.id)
            .eq('user_id', scope.account.auth_user_id)
            .eq('archived', false)
            .in('location_id', scope.ids)
            .not('issue_pattern', 'is', null)
            .order('updated_at', { ascending: false })
            .order('id')
            .range(offset, offset + 499),
        )
      : [],
  ])
  const cases = new Map<string, Issue>()
  const volume = Map.groupBy(
    days.filter((d) => !d.pattern),
    (d) => d.location_id,
  )
  const totals = new Map(
    [...volume].map(([id, days]) => {
      let total = 0,
        priorTotal = 0,
        pending = 0,
        priorPending = 0
      for (const day of days) {
        if (day.day >= scope.start) {
          total += day.n
          pending += day.pending
        } else {
          priorTotal += day.n
          priorPending += day.pending
        }
      }
      return [id, { total, priorTotal, incomplete: pending > total * 0.1 || priorPending > priorTotal * 0.1 }]
    }),
  )
  function get(location: string, pattern: string, title: string, category: string) {
    const key = location + '/' + pattern
    const old = cases.get(key)
    if (old) return old
    const base = volume.get(location) ?? []
    const issue: Issue = {
      location,
      pattern,
      title,
      category,
      days: [],
      volume: base,
      events: [],
      investigations: [],
      count: 0,
      prior: 0,
      urgent: 0,
      first: '',
      last: '',
      ...(totals.get(location) ?? { total: 0, priorTotal: 0, incomplete: false }),
    }
    cases.set(key, issue)
    return issue
  }
  for (const d of days) {
    if (!d.pattern) continue
    const issue = get(d.location_id, d.pattern, d.title, d.category)
    if (d.day < scope.start) {
      issue.prior += d.n
      continue
    }
    issue.days.push(d)
    issue.first ||= d.day
    issue.last = d.day
    issue.count += d.n
    issue.urgent += d.urgent
  }
  for (const event of events)
    get(event.location_id, event.pattern, event.title, event.category).events.push(event)
  for (const thread of threads)
    get(
      thread.location_id,
      thread.issue_pattern,
      thread.issue_title,
      thread.issue_category,
    ).investigations.push(thread)
  return [...cases.values()].filter((i) => i.count >= 2 || i.events.length || i.investigations.length)
}
export async function observations(scope: WorkspaceScope, pattern: string, offset = 0, limit = 15) {
  if (!scope.ids.length || !/^[a-f0-9]{32}$/.test(pattern)) return []
  return checked(
    await scope.admin
      .rpc('recurring_observations', { p_locations: scope.ids, p_start: scope.start, p_end: scope.end })
      .eq('pattern', pattern)
      .order('at', { ascending: false })
      .order('id')
      .range(offset, offset + limit - 1),
  ) as Observation[]
}
