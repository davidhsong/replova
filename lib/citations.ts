import type { Source } from './assistantTypes'

export const citationTypes = [
  'feedback',
  'review',
  'knowledge',
  'procedure',
  'action',
  'workflow',
  'investigation',
  'turn-metrics',
  'issue-event',
  'issue',
  'person',
  'role',
  'directory',
  'metric',
  'connector',
] as const
export type Citation = {
  type: (typeof citationTypes)[number]
  id: string
  version?: number
  location?: string
  workspace?: string
  start?: string
  end?: string
  digest?: string
  offset?: number
  length?: number
}
export type Inspection = {
  title: string
  body: string
  original: string
  metadata: Record<string, string | number | boolean | null>
  site: string | null
  stamp: string | null
  workspace: string
  workspaceName: string
  locationName: string
  digest?: string
  excerpt?: string
}
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i
function day(s: unknown) {
  return (
    typeof s === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s)
  )
}
export function validCitation(value: unknown): value is Citation {
  if (!value || typeof value !== 'object') return false
  const r = value as Citation
  if (r.version !== undefined && !['procedure', 'action', 'workflow', 'knowledge'].includes(r.type))
    return false
  if (!citationTypes.includes(r.type) || typeof r.id !== 'string') return false
  if (r.digest !== undefined && (typeof r.digest !== 'string' || !/^[0-9a-f]{64}$/.test(r.digest)))
    return false
  if (r.workspace !== undefined && !uuid.test(r.workspace)) return false
  if (r.type === 'connector' && (!r.workspace || !r.digest)) return false
  if (r.location !== undefined && r.location !== 'all' && !uuid.test(r.location)) return false
  if (
    r.version !== undefined &&
    (!Number.isSafeInteger(r.version) || r.version < (r.type === 'workflow' ? 0 : 1) || r.version > 999999999)
  )
    return false
  if (['knowledge', 'procedure'].includes(r.type) && !r.version) return false
  if (r.offset !== undefined || r.length !== undefined) {
    if (
      !Number.isSafeInteger(r.offset) ||
      !Number.isSafeInteger(r.length) ||
      r.offset! < 0 ||
      r.offset! > (r.type === 'connector' ? 180000 : 65536) ||
      r.length! < 1 ||
      r.length! > 2000
    )
      return false
  }
  if (r.type === 'issue' || r.type === 'metric')
    return (
      day(r.start) &&
      day(r.end) &&
      r.end! >= r.start! &&
      (r.type === 'metric' ? r.id === 'ratings' : /^[a-f0-9]{32}$/.test(r.id) && uuid.test(r.location || ''))
    )
  return r.type === 'issue-event' ? /^\d{1,19}$/.test(r.id) : uuid.test(r.id)
}

// Older records carry internal navigation targets. Translate only recognized product routes.
export function citationFromHref(href: string, version?: number): Citation | undefined {
  if (typeof href !== 'string' || !href.startsWith('/dashboard') || href.includes('\\')) return
  const u = new URL(href, 'https://replova.invalid'),
    p = u.pathname,
    q = u.searchParams
  const location = q.get('location') || undefined
  const ref = (type: Citation['type'], id?: string | null, extra?: Partial<Citation>) => {
    const candidate = { type, id, location, ...extra }
    return validCitation(candidate) ? candidate : undefined
  }
  if (p === '/dashboard/feedback') return ref('feedback', q.get('entry'))
  if (p === '/dashboard/knowledge/procedure' || (p === '/dashboard/playbooks' && q.has('book')))
    return ref('procedure', q.get('procedure') || q.get('book'), {
      version: version ?? Number(q.get('version')),
    })
  if (p === '/dashboard/knowledge/role') return ref('role', q.get('role'))
  if (p.startsWith('/dashboard/knowledge/'))
    return ref('knowledge', p.split('/')[3], { version: version ?? Number(q.get('version')) })
  if (p.startsWith('/dashboard/playbooks/')) return ref('workflow', p.split('/')[3], { version })
  if (p === '/dashboard/playbooks') return ref('workflow', q.get('plan'))
  if (p === '/dashboard/corrective-actions') return ref('action', q.get('id'), { version })
  if (p === '/dashboard/workflows' && q.has('run')) return ref('action', q.get('run'), { version })
  if (p === '/dashboard/assistant') return ref('investigation', q.get('turn') || q.get('conversation'))
  if (p === '/dashboard/team') return ref('person', q.get('member'))
  if (p === '/dashboard/themes' && q.has('snapshot')) return ref('issue-event', q.get('snapshot'))
  const period = { start: q.get('start') || undefined, end: q.get('end') || undefined }
  if (p === '/dashboard/themes') return ref('issue', q.get('pattern'), period)
  if (p === '/dashboard') return ref('metric', 'ratings', period)
}
const allowedTypes: Record<Source['kind'], ReadonlyArray<Citation['type']>> = {
  Connector: ['connector'],
  Knowledge: ['knowledge'],
  Feedback: ['feedback', 'review'],
  Procedure: ['procedure'],
  Workflow: ['action', 'workflow'],
  Team: ['directory', 'role', 'person'],
  Metric: ['turn-metrics', 'metric', 'issue'],
  Investigation: ['investigation', 'issue-event', 'issue'],
}
export function sourceCitation(s: Source, workspace?: string): Citation | undefined {
  let ref = s.citation
  if (!ref) {
    if (s.kind === 'Team' && s.href === '/dashboard/playbook' && s.sourceId)
      ref = { type: 'role', id: s.sourceId }
    else if (s.kind === 'Team' && s.href === '/dashboard/team' && workspace)
      ref = { type: 'directory', id: workspace }
    else ref = citationFromHref(s.href, s.version)
  }
  if (!validCitation(ref) || !allowedTypes[s.kind]?.includes(ref.type)) return
  if ((s.sourceId && s.sourceId !== ref.id) || (s.version !== undefined && s.version !== ref.version)) return
  return ref
}
export function citedIndices(line: string, sources: Source[]) {
  return [
    ...new Set(
      Array.from(line.matchAll(/\[S(\d+)\]/g), (m) => Number(m[1])).filter(
        (n) => Number.isSafeInteger(n) && n > 0 && n <= sources.length && !!sourceCitation(sources[n - 1]),
      ),
    ),
  ]
}

// Consumers of older Source records still expect detail. The inspector recovers the passage from its locator.
export function sourceReceipt(source: Source): Source {
  return {
    kind: source.kind,
    label: source.label,
    href: source.href,
    citation: source.citation,
    sourceId: source.sourceId,
    version: source.version,
    permittedMethod: source.permittedMethod,
    conflict: source.conflict,
    unavailable: source.unavailable,
    retrievedAt: source.retrievedAt || new Date().toISOString(),
    detail: '',
  }
}
