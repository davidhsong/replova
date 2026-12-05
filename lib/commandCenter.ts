import type { Sample } from './correctiveActions'
import type { Query } from './pilot/feedback'
import { isoDay } from './pilot/workflow'

export type WorkItem = {
  id: string
  site: string
  revision: number
  title: string
  label: string
  at: string
}
export type Activity = Omit<WorkItem, 'site' | 'revision'> & {
  kind: 'investigation' | 'action' | 'workflow'
  site: string | null
  revision: number | null
  n: number
}
export type Operations = {
  queueCount: number
  approvals: number
  queue: WorkItem[]
  patterns: {
    site: string
    pattern: string
    title: string
    reports: number
    stage: string
    hasGuidance: boolean | null
  }[]
  activity: Activity[]
  impacts: (Omit<WorkItem, 'label'> & { baseline: Sample; outcome: Sample })[]
}

// A URL wins over the corresponding preference. Never restore a location that left the workspace.
export function commandFilters(q: Query, saved: string | undefined, sites: string[]): Query {
  const prefs = new URLSearchParams(saved)
  const location = prefs.get('location') || ''
  const result = { ...q }
  if (!q.location && (location === 'all' || sites.includes(location))) result.location = location
  if (q.range || q.start || q.end) return result
  const range = prefs.get('range')
  if (range && ['7', '30', '90', '365', 'all'].includes(range)) result.range = range
  if (range === 'custom') {
    const start = prefs.get('start'),
      end = prefs.get('end')
    if (isoDay(start) && isoDay(end) && start <= end) Object.assign(result, { range, start, end })
  }
  return result
}
