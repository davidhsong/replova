import 'server-only'
import { checked, pilotContext } from './pilot/access'
import type { Source } from './assistantTypes'
export type Owner = Awaited<ReturnType<typeof pilotContext>>
export const categories = [
  'Business information',
  'Policy',
  'Training',
  'Approved communication',
  'Operational guardrail',
]
export function activeSites(owner: Owner) {
  return owner.locations.filter((s) => s.workspace_id === owner.workspace.id)
}
export function scoped(owner: Owner) {
  const ids = activeSites(owner).map((s) => s.id)
  return ids.length ? 'location_id.is.null,location_id.in.(' + ids.join(',') + ')' : 'location_id.is.null'
}
export async function knowledgeMatches(
  owner: Pick<Owner, 'admin' | 'workspace'>,
  location: string | null,
  query: string,
): Promise<Source[]> {
  const stop = new Set(
    'this that what when should could with about from most common customer customers create action plan improve there does have some week last would please procedure policy business'.split(
      ' ',
    ),
  )
  const words = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])]
    .filter((w) => !stop.has(w))
    .slice(0, 24)
  if (!words.length) return []
  const rows =
    checked(
      await owner.admin.rpc('match_operating_knowledge', {
        p_workspace: owner.workspace.id,
        p_location: location,
        p_words: words,
      }),
    ) ?? []
  const matches: Source[] = rows.map(
    (r: {
      source_id: string
      version: number
      category: string
      title: string
      topic: string
      passage: string
      conflict: boolean
    }) => ({
      kind: 'Knowledge',
      label: r.category + ' · ' + r.title + ' · v' + r.version,
      detail: r.conflict
        ? 'Conflicting approved guidance for ' +
          r.topic +
          '. Ask the owner to resolve before recommending an action.'
        : r.passage,
      href: '/dashboard/knowledge/' + r.source_id + '?version=' + r.version,
      sourceId: r.source_id,
      version: r.version,
      passage: r.passage,
      conflict: r.conflict,
    }),
  )
  const filter = words
    .slice(0, 8)
    .flatMap((w) => ['title', 'category', 'description'].map((f) => f + '.ilike.%' + w + '%'))
    .join(',')
  const procedures =
    checked(
      await owner.admin
        .from('playbook_procedures')
        .select('id,title,description,objective,steps,current_version')
        .eq('workspace_id', owner.workspace.id)
        .eq('status', 'active')
        .or(filter)
        .order('updated_at', { ascending: false })
        .limit(4),
    ) ?? []
  for (const p of procedures) {
    const passages = [...(Array.isArray(p.steps) ? p.steps : []), p.description, p.objective].filter(
      (x): x is string => typeof x === 'string' && !!x.trim(),
    )
    const passage = (
      passages.find((x) => words.some((w) => x.toLowerCase().includes(w))) ??
      passages[0] ??
      p.title
    ).slice(0, 480)
    matches.push({
      kind: 'Procedure',
      label: p.title + ' \u00b7 v' + p.current_version,
      detail: passage,
      passage,
      sourceId: p.id,
      version: p.current_version,
      href: '/dashboard/knowledge/procedure?procedure=' + p.id + '&version=' + p.current_version,
    })
  }
  return matches
}
export function availability(row: { status: string; effective: string; expires: string | null }) {
  const today = new Date().toISOString().slice(0, 10)
  return row.status !== 'Approved'
    ? row.status
    : row.effective > today
      ? 'Scheduled'
      : row.expires && row.expires < today
        ? 'Expired'
        : 'Approved'
}
