import { validCitation } from '@/lib/citations'
import { authorizeTurns, inspectSources } from '@/lib/evidenceInspection'
import { turnFields } from '@/lib/assistantStore'
import type { AssistantTurn } from '@/lib/assistantTypes'
import { checked, pilotContext } from '@/lib/pilot/access'
import { approvedScope } from '@/lib/approvedDashboard'

export async function GET(request: Request) {
  const respond = (body: unknown, status: number) =>
    Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
  const query = new URL(request.url).searchParams
  const raw = query.get('source')
  if (!raw || raw.length > 1400) return respond({ error: 'Invalid citation.' }, 400)
  let ref: unknown
  try {
    ref = JSON.parse(raw)
  } catch {
    return respond({ error: 'Invalid citation.' }, 400)
  }
  if (!validCitation(ref)) return respond({ error: 'Invalid citation.' }, 400)
  const workspace = query.get('workspace')
  const owner = workspace ? await approvedScope() : await pilotContext()
  if (workspace && (workspace !== owner.workspace.id || !['knowledge','procedure'].includes(ref.type)))
    return respond({error:'Source unavailable.'},404)
  const [record] = await inspectSources(owner, [ref])
  if (!record) return respond({ error: 'Source unavailable.' }, 404)
  if (ref.type === 'investigation') {
    const url = new URL(record.original, request.url)
    const turn = checked(
      await owner.admin
        .from('assistant_turns')
        .select(turnFields)
        .eq('conversation_id', url.searchParams.get('conversation'))
        .eq('id', url.hash.slice(6))
        .maybeSingle<AssistantTurn>(),
    )
    if (!turn) return respond({ error: 'Source unavailable.' }, 404)
    const [allowed] = await authorizeTurns(owner, [turn])
    record.body = allowed.answer || record.body
    record.metadata['Execution status'] = turn.status
    record.metadata['Finding type'] = 'Historical AI assessment'
  }
  return respond(record, 200)
}
