import 'server-only'
import { checked, pilotContext } from './pilot/access'
import { procedureSource } from './playbookOperating'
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
  owner: Pick<Owner, 'admin'> & {workspace:{id:string}},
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
    .flatMap((w) => ['title', 'category', 'description','trigger_text'].map((f) => f + '.ilike.%' + w + '%'))
    .join(',')
  const procedures =
    checked(
      await owner.admin
        .from('playbook_library')
        .select('id,title,description,objective,steps,current_version,operating')
        .eq('workspace_id', owner.workspace.id)
        .eq('status', 'active').not('approved_by','is',null)
        .or(location?'site.is.null,site.eq.'+location:'site.is.null')
        .or(filter)
        .order('updated_at', { ascending: false })
        .limit(4),
    ) ?? []
  for (const p of procedures) matches.push(procedureSource(p,words))
  const restricted = matches.filter(s=>s.kind==='Procedure' && s.permittedMethod && s.permittedMethod!=='Any supported method')
  if(new Set(restricted.map(s=>s.permittedMethod)).size>1) for(const s of restricted) { s.conflict=true; s.detail='Incompatible permitted methods across matching playbooks. Resolve applicability before acting.\n'+s.detail }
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
