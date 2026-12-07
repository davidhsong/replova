import 'server-only'
import { retrieveContext } from './workspaceContext'
import { authorizeSources,inspectSources } from './evidenceInspection'
import { procedureSource } from './playbookOperating'
import { createHash } from 'node:crypto'
import { notFound } from 'next/navigation'
import { checked } from './pilot/access'
import { isUuid } from './playbook'
import { readThread } from './assistantStore'
import { knowledgeMatches } from './businessKnowledge'
import type { Evidence, Source } from './assistantTypes'
import { issueDirectory, observations } from './recurringIssues'
import type { WorkspaceBook } from './dashboardPlan'
import { dashboardUrl, feedbackPage, feedbackScope, type WorkspaceScope } from './workspaceFeedback'
import type { Query } from './pilot/feedback'

export const actionPath = '/dashboard/corrective-actions'
export const actionStages = [
  'Draft',
  'Awaiting approval',
  'Changes requested',
  'Approved',
  'In progress',
  'Blocked',
  'Monitoring',
  'Completed',
  'Rejected',
  'Canceled',
]
export const methods = ['Human task', 'Create internal task', 'Recommendation']
export type Proposal = {
  title: string
  problem: string
  steps: string
  success: string
  impact: string
  priority: string
  method: string
  days: number
  person: string
  assignee: string
  due: string
}
export type Origin = {
  kind: string
  label: string
  workflow?: string
  workflowVersion?: number
  href?: string
  pattern?: string
  plan?: string
  thread?: string
  turn?: string
  procedure?: string
  start?: string
  end?: string
}
export type Sample = { start: string; end: string; matches: number; total: number; pending: number }
export type CorrectiveAction = {
  id: string
  location_id: string
  origin: Origin
  sources: Source[]
  proposal: Proposal
  stage: string
  revision: number
  task_id: string | null
  pattern: string | null
  started_at: string | null
  completed_at: string | null
  baseline: Sample | null
  outcome: Sample | null
  updated_at: string
}
export function approval(stage: string) {
  if (['In progress', 'Monitoring', 'Completed', 'Approved', 'Blocked'].includes(stage)) return 'Approved'
  return stage === 'Draft' ? 'Needs review' : stage
}
export function execution(stage: string) {
  if (['Rejected', 'Canceled'].includes(stage)) return 'Closed before start'
  if (['Monitoring', 'Completed'].includes(stage)) return 'Work complete'
  if (stage === 'Approved') return 'Ready to start'
  return ['In progress', 'Blocked'].includes(stage) ? stage : 'Pending'
}

export async function actionSeed(q: Query, manualProblem = '') {
  let scope = await feedbackScope({ ...q, range: q.range || (q.start ? 'custom' : '30') })
  let pattern = q.pattern,
    plan = q.plan,
    category = '',
    topic = manualProblem,
    instruction = ''
  let origin: Origin = { kind: 'Manual', label: 'Owner proposal' }
  const sources: Source[] = []
  const connectorSources: Source[] = []
  if (q.thread) {
    const { thread, owner } = await readThread(q.thread)
    const turn =
      isUuid(q.turn) &&
      checked(
        await owner.admin
          .from('assistant_turns')
          .select('evidence,answer')
          .eq('conversation_id', thread.id)
          .eq('id', q.turn)
          .eq('status', 'complete')
          .maybeSingle(),
      )
    if (!turn) notFound()
    const evidence = turn.evidence as Evidence
    evidence.sources=await authorizeSources(owner,evidence.sources || [])
    if (evidence.sources.some(s=>s.unavailable) || (await inspectSources(owner,evidence.dependencies || [])).some(r=>!r)) notFound()
    connectorSources.push(...evidence.sources.filter(s => s.kind === 'Connector'))
    const inherited = (evidence.dependencies || []).filter(ref => ref.type === 'connector' &&
      !connectorSources.some(s => s.citation?.id === ref.id && s.citation.digest === ref.digest))
    connectorSources.push(...await authorizeSources(owner, inherited.map(citation => ({
      kind: 'Connector', citation, detail: '', label: '', href: '',
    }))))
    const location = evidence.proposal?.location || thread.location_id
    if (!location || !thread.location_ids.includes(location) || (q.location && q.location !== location))
      notFound()
    scope = await feedbackScope({ location, start: thread.start_day, end: thread.end_day })
    pattern = thread.issue_pattern || undefined
    plan = evidence.result?.id
    category = evidence.proposal?.key || ''
    if (pattern) {
      const recommendations = turn.answer.split('**Recommended next steps**')[1]?.split('**')[0]?.trim()
      if (recommendations) instruction = recommendations.slice(0, 1800)
    }
    topic = evidence.proposal?.theme || thread.title
    origin = {
      kind: pattern ? 'Investigation' : 'Conversation',
      label: thread.title,
      thread: thread.id,
      turn: q.turn,
      href: dashboardUrl('/dashboard/assistant', { conversation: thread.id }),
    }
    if (thread.location_id === location && !pattern && !category) {
      for (const source of evidence.sources || []) if (source.kind === 'Feedback') sources.push(source)
    }
  }
  const location = scope.location
  if (!location || !scope.ids.includes(location.id)) notFound()
  if (plan) {
    if (!isUuid(plan)) notFound()
    const book = checked(
      await scope.admin
        .from('issue_playbooks')
        .select('*')
        .eq('location_id', location.id)
        .eq('is_test', false)
        .eq('id', plan)
        .is('archived_at', null)
        .maybeSingle<WorkspaceBook>(),
    )
    if (!book) notFound()
    if (!origin.thread)
      origin = {
        kind: 'Playbook',
        label: book.dashboard_plan.title || book.theme,
        href: dashboardUrl('/dashboard/playbooks', { location: location.id, plan }),
      }
    origin.plan = book.id
    topic = book.theme
    instruction ||= book.dashboard_plan.recommendation || ''
    const historicSources:Source[]=[]
    for (const e of book.snapshot.evidence || []) {
      const entry = e as typeof e & { comment?: string; details?: { excerpt: string }[] }
      historicSources.push({
        kind: 'Feedback',
        label: e.at.slice(0, 10),
        detail: e.excerpt || entry.details?.[0]?.excerpt || entry.comment || 'Open the original submission.',
        sourceId: e.id,
        href: dashboardUrl('/dashboard/feedback', { location: location.id, entry: e.id }),
      })
    }
    sources.push(...(await authorizeSources(scope,historicSources)).filter(s=>!s.unavailable))
  }
  if (pattern) {
    const issue = (await issueDirectory(scope)).find(
      (i) => i.pattern === pattern && i.location === location.id && i.count >= 2,
    )
    if (!issue) notFound()
    category = issue.category
    if (!origin.thread)
      origin = {
        kind: 'Recurring issue',
        label: issue.title,
        href: dashboardUrl('/dashboard/themes', {
          location: location.id,
          pattern,
          start: scope.start,
          end: scope.end,
        }),
      }
    origin.pattern = pattern
    origin.plan ||= issue.events.find((e) => e.plan_id)?.plan_id || undefined
    topic = issue.title
    sources.length = 0
    for (const row of await observations(scope, pattern, 0, 8))
      sources.push({
        kind: 'Feedback',
        label: row.day,
        sourceId: row.id,
        detail: row.passage,
        href: dashboardUrl('/dashboard/feedback', { location: location.id, entry: row.id }),
      })
  } else if (category && !plan) {
    const page = await feedbackPage({ ...scope, q: { theme: category, polarity: 'concern' } }, 0, 8)
    for (const row of page.rows)
      sources.push({
        kind: 'Feedback',
        label: row.created_at.slice(0, 10),
        sourceId: row.id,
        detail: row.comment,
        href: dashboardUrl('/dashboard/feedback', { location: location.id, entry: row.id }),
      })
  }
  if (q.feedback && origin.kind === 'Manual') {
    if (!isUuid(q.feedback)) notFound()
    const row = checked(
      await scope.admin
        .from('tap_feedback')
        .select('id,comment,created_at')
        .eq('location_id', location.id)
        .eq('is_test', false)
        .eq('id', q.feedback)
        .maybeSingle(),
    )
    if (!row) notFound()
    const href = dashboardUrl('/dashboard/feedback', { location: location.id, entry: row.id })
    sources.push({
      kind: 'Feedback',
      sourceId: row.id,
      label: row.created_at.slice(0, 10),
      href,
      detail: row.comment || 'Rating-only submission',
    })
    origin = { kind: 'Manual', label: 'Original feedback', href }
    topic = row.comment.slice(0, 160)
  }
  if (q.procedure && !origin.thread && !plan && !pattern) {
    if (!isUuid(q.procedure)) notFound()
    const p = checked(
      await scope.admin
        .from('playbook_library')
        .select('id,title,steps,description,objective,current_version,operating')
        .eq('workspace_id', scope.workspace.id)
        .eq('id', q.procedure)
        .eq('status', 'active').not('approved_by','is',null).or('site.is.null,site.eq.'+location.id)
        .maybeSingle(),
    )
    if (!p) notFound()
    const href = dashboardUrl('/dashboard/knowledge/procedure', {
      procedure: p.id,
      version: String(p.current_version),
    })
    topic = p.title
    origin = { kind: 'Procedure', label: p.title, procedure: p.id, href }
    sources.push(procedureSource(p,[]))
  }
  origin.start = scope.start
  origin.end = scope.end
  if (topic) {
    if (!sources.some((s) => s.kind === 'Feedback')) {
      const candidates = await feedbackPage(
        { ...scope, q: { search: topic.slice(0, 200), written: '1' } },
        0,
        5,
      )
      for (const row of candidates.rows) {
        if (row.source !== 'nfc' || !row.comment.toLowerCase().includes(topic.slice(0, 200).toLowerCase()))
          continue
        sources.push({
          kind: 'Feedback',
          label: row.created_at.slice(0, 10),
          detail: row.comment,
          sourceId: row.id,
          href: dashboardUrl('/dashboard/feedback', { location: location.id, entry: row.id }),
        })
      }
    }
    const guidance = await knowledgeMatches(
      scope,
      location.id,
      [topic, ...sources.slice(0, 2).map((s) => s.detail)].join(' '),
    )
    sources.push(...guidance.filter((s) => !sources.some((v) => v.href === s.href)))
  }
  const matched = topic ? await retrieveContext(scope, topic) : []
  const byRevision = new Map([...matched, ...connectorSources].map(s => [s.citation?.id, s]))
  sources.push(...byRevision.values())
  const limits = new Set(sources.filter(s=>s.kind==='Procedure' && s.permittedMethod && s.permittedMethod!=='Any supported method').map(s=>s.permittedMethod!))
  const procedure = sources.find((s) => s.kind === 'Procedure' && !s.conflict)
  const investigationSteps: Record<string, string> = {
    'wait-times':
      'Record when the reported wait begins and when service begins for a sample of visits. Review the longest waits, agree on one change to the handoff and check subsequent feedback for the same delay.',
    billing:
      'Review a sample of recent billing records for the reported discrepancy. Document where the amounts diverge and verify the proposed correction against another sample.',
    accuracy:
      'Compare a sample of requested items or services with what was delivered. Identify the missed check, revise that step and verify the next sample.',
  }
  const proposal: Proposal = {
    title: topic ? (/^review\b/i.test(topic) ? topic : 'Review ' + topic).slice(0, 180) : '',
    problem: topic,
    steps:
      instruction ||
      (procedure
        ? 'Review ' +
          procedure.label +
          ' with the responsible team. Check the documented step “' +
          (procedure.passage || procedure.detail) +
          '” and record the discrepancy and agreed change.'
        : investigationSteps[category] ||
          (topic
            ? 'Review the evidence for ' +
              topic +
              '. Identify the affected process step, document one change and record what the team observed.'
            : '')),
    impact:
      origin.kind === 'Procedure'
        ? 'Make the documented steps easier to follow and verify at this location.'
        : topic
          ? 'Reduce repeat reports of ' + topic + ' and make the affected process more consistent.'
          : '',
    success: pattern
      ? 'Compare the share of feedback reporting this issue before and after the change.'
      : topic
        ? procedure
          ? 'Document the change and verify it against the linked procedure.'
          : 'Record the agreed process change and a follow-up observation at this location.'
        : '',
    days: 14,
    due: '',
    person: '',
    assignee: 'Workspace owner',
    method: limits.size===1 ? [...limits][0] : 'Human task',
    priority: 'Normal',
  }
  const guidanceVersion = createHash('sha256')
    .update(
      JSON.stringify(
        sources
          .filter((s) => s.kind === 'Knowledge' || s.kind === 'Procedure' || s.kind === 'Connector')
          .map((s) => [s.sourceId || s.citation?.id, s.version || s.citation?.digest, Boolean(s.conflict)])
          .sort(),
      ),
    )
    .digest('hex')
  return { origin, sources, proposal, scope, location, guidanceVersion }
}

export async function readCorrectiveAction(scope: WorkspaceScope, id: string) {
  if (!isUuid(id) || !scope.ids.length) notFound()
  const action = checked(
    await scope.admin
      .from('corrective_actions')
      .select('*')
      .eq('id', id)
      .in('location_id', scope.ids)
      .maybeSingle<CorrectiveAction>(),
  )
  if (!action) notFound()
  return action
}
