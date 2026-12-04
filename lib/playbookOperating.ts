import type { Source } from './assistantTypes'
import type { PlaybookProcedureSnapshot } from './playbook'
export const playbookMethods = [
  'Any supported method',
  'Recommendation',
  'Human task',
  'Create internal task',
] as const
export type Operating = {
  site?: string
  trigger?: string
  requirements?: string
  method?: string
  restrictions?: string
  conflict?: string
}
export type PlaybookBasis = {
  issue: string
  pattern: string
  site: string
  start: string
  end: string
  sources: Source[]
}
export type LibrarySnapshot = PlaybookProcedureSnapshot & { operating?: Operating; basis?: PlaybookBasis }
export type LibraryEntry = LibrarySnapshot & {
  id: string
  current_version: number
  lock_version: number
  updated_at: string
  approved_by: string | null
  site: string | null
  owner_name: string
  role_name: string | null
}

export function procedureSource(
  p: Pick<
    LibraryEntry,
    'id' | 'title' | 'steps' | 'description' | 'objective' | 'current_version' | 'operating'
  >,
  words: string[],
): Source {
  const parts = [...p.steps, p.description, p.objective].filter(Boolean)
  const passage = (
    parts.find((s) => words.some((w) => s.toLowerCase().includes(w))) ||
    parts[0] ||
    p.title
  ).slice(0, 480)
  const r = p.operating
  const limits = r
    ? [
        r.conflict && 'Unresolved policy conflict: ' + r.conflict,
        r.restrictions && 'Restrictions: ' + r.restrictions,
        r.method && 'Permitted execution method: ' + r.method,
        r.requirements && 'Required conditions: ' + r.requirements,
        r.trigger && 'Applies when: ' + r.trigger,
        'Corrective work requires owner approval; external workflows require separate authorization.',
      ]
        .filter(Boolean)
        .join('\n')
    : ''
  return {
    kind: 'Procedure',
    label: p.title + ' · v' + p.current_version,
    sourceId: p.id,
    version: p.current_version,
    passage,
    permittedMethod: r?.method,
    detail: [limits, passage].filter(Boolean).join('\n'),
    conflict: Boolean(r?.conflict?.trim()),
    href: '/dashboard/knowledge/procedure?procedure=' + p.id + '&version=' + p.current_version,
  }
}
