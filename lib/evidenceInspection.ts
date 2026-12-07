import 'server-only'
import { createHash } from 'node:crypto'
import { checked, type pilotContext } from './pilot/access'
import { sourceCitation, validCitation, type Citation, type Inspection } from './citations'
import type { AssistantTurn, Source } from './assistantTypes'
import { inspectContext } from './workspaceContext'

type Owner = Pick<Awaited<ReturnType<typeof pilotContext>>, 'admin' | 'account' | 'workspace' | 'locations'>
type RecordRow = Omit<Inspection, 'workspace' | 'workspaceName' | 'locationName'> & { slot: number }

export async function inspectSources(owner: Owner, refs: (Citation | undefined)[]) {
  const verified = refs.flatMap((ref, index) => (validCitation(ref) ? [{ ref, index }] : []))
  const result: (Inspection | null)[] = Array(refs.length).fill(null)
  const connectors = verified.filter(item => item.ref.type === 'connector')
  const internal = verified.filter(item => item.ref.type !== 'connector')
  const records = await inspectContext(owner, connectors.map(item => item.ref))
  connectors.forEach((item, index) => {
    const record = records[index]
    const {offset, length} = item.ref
    result[item.index] = record && { ...record, excerpt: offset !== undefined && length ? record.body.slice(offset, offset + length) : undefined }
  })
  for (let i = 0; i < internal.length; i += 100) {
    const batch = internal.slice(i, i + 100)
    const rows = checked(
      await owner.admin.rpc('inspect_evidence', {
        p_actor: owner.account.auth_user_id,
        p_workspace: owner.workspace.id,
        p_refs: batch.map((r) => r.ref),
      }),
    ) as RecordRow[]
    for (const row of rows) {
      const { ref, index } = batch[row.slot - 1]
      const digest = ['feedback', 'review', 'person', 'role'].includes(ref.type)
        ? createHash('sha256')
            .update(JSON.stringify([row.title, row.body, row.metadata, row.site]))
            .digest('hex')
        : undefined
      if (ref.digest && ref.digest !== digest) continue
      result[index] = {
        digest,
        ...row,
        workspace: owner.workspace.id,
        workspaceName: owner.workspace.name,
        locationName: row.site
          ? owner.locations.find((l) => l.id === row.site)?.name || 'Location'
          : 'Workspace',
        excerpt:
          ref.offset !== undefined && ref.length
            ? row.body?.slice(ref.offset, ref.offset + ref.length)
            : undefined,
      }
    }
  }
  return result
}

export async function authorizeSources(owner: Owner, sources: Source[]) {
  const refs = sources.map((s) => sourceCitation(s, owner.workspace.id))
  const records = await inspectSources(owner, refs)
  return sources.map((s, i): Source => {
    const r = records[i],
      ref = refs[i]
    if (!r || !ref)
      return { kind: s.kind, label: 'Source unavailable', href: '', detail: '', unavailable: true }
    if (!s.citation && ref.type === 'investigation' && /unverified/i.test(s.detail))
      return { kind: s.kind, label: 'Source unavailable', href: '', detail: '', unavailable: true }
    const quote = s.passage || (s.kind === 'Feedback' ? s.detail : '')
    const offset = quote ? (r.body || '').indexOf(quote) : -1
    if (s.kind === 'Feedback' && quote && r.body && offset < 0)
      return { kind: s.kind, label: 'Source unavailable', href: '', detail: '', unavailable: true }
    const citation = {
      ...ref,
      digest: r.digest,
      workspace: owner.workspace.id,
      ...(r.site ? { location: r.site } : {}),
      ...(offset >= 0 ? { offset, length: Math.min(quote.length, 2000) } : {}),
    }
    return {
      ...s,
      citation,
      href: r.original,
      label: r.title + (ref.version ? ' · v' + ref.version : ''),
      passage: offset >= 0 ? quote : r.excerpt,
      detail: r.excerpt || (offset >= 0 ? quote : (r.body || '').slice(0, 480)),
    }
  })
}
export async function authorizeTurns(owner: Owner, turns: AssistantTurn[]) {
  const all = await authorizeSources(
    owner,
    turns.flatMap((t) =>
      (t.evidence.sources || []).map((s) =>
        s.kind === 'Metric' && !s.citation && t.evidence.metrics?.length
          ? { ...s, citation: { type: 'turn-metrics' as const, id: t.id } }
          : s,
      ),
    ),
  )
  const unique = new Map<string, Citation>()
  for (const turn of turns)
    for (const ref of turn.evidence.dependencies || []) unique.set(JSON.stringify(ref), ref)
  const keys = [...unique.keys()]
  const data = await inspectSources(owner, [...unique.values()])
  const missing = new Set(keys.filter((_, i) => !data[i]))
  let offset = 0
  return turns.map((t) => {
    const length = t.evidence.sources?.length || 0
    const sources = all.slice(offset, offset + length)
    offset += length
    const legacyRoster =
      t.evidence.sources?.length === 1 &&
      t.evidence.sources[0].href === '/dashboard/team' &&
      !t.evidence.sources[0].citation
    if (
      legacyRoster ||
      sources.some((s) => s.unavailable) ||
      t.evidence.dependencies?.some((ref) => missing.has(JSON.stringify(ref)))
    )
      return {
        ...t,
        answer:
          'Some supporting records are no longer accessible. Start a new investigation with current evidence.',
        follow_ups: [],
        evidence: { sources },
      }
    return { ...t, evidence: { ...t.evidence, sources } }
  })
}
