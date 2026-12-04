import 'server-only'
import type { Conversation, Evidence, Source } from './assistantTypes'
import { knowledgeMatches } from './businessKnowledge'
import { checked } from './pilot/access'
import { issueDirectory, observations } from './recurringIssues'
import { dashboardUrl, shiftDay, type WorkspaceScope } from './workspaceFeedback'

export async function issueInvestigation(scope: WorkspaceScope, thread: Conversation) {
  const issue = (await issueDirectory(scope)).find(
    (i) => i.pattern === thread.issue_pattern && i.location === thread.location_id,
  )
  if (!issue || issue.count < 2)
    throw new Error('The original issue no longer has two supporting responses in this period.')
  const rows = await observations(scope, issue.pattern, 0, 8)
  const terms = [issue.title, ...rows.slice(0, 3).map((r) => r.passage)].join(' ')
  const words = [...new Set(terms.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [])]
    .filter(
      (w) =>
        !['there', 'this', 'that', 'were', 'with', 'very', 'took', 'again', 'while', 'someone'].includes(w),
    )
    .slice(0, 8)
  const linkedPlan = issue.events.find((e) => e.plan_id)?.plan_id
  const [knowledge, roles, plans] = await Promise.all([
    knowledgeMatches(scope, issue.location, terms),
    words.length
      ? scope.admin
          .from('playbook_roles')
          .select('id,name,responsibilities')
          .eq('workspace_id', scope.workspace.id)
          .eq('active', true)
          .or(
            words.flatMap((w) => ['name', 'responsibilities'].map((f) => f + '.ilike.%' + w + '%')).join(','),
          )
          .order('name')
          .limit(5)
          .then(checked)
      : [],
    scope.admin
      .from('issue_playbooks')
      .select('id,theme,dashboard_plan,state')
      .eq('location_id', issue.location)
      .eq('category_id', issue.category)
      .eq('is_test', false)
      .is('archived_at', null)
      .order('created_at', { ascending: false })
      .limit(5)
      .then(checked),
  ])
  const sources: Source[] = rows.map((r) => ({
    kind: 'Feedback',
    label: r.day + ' · ' + r.rating + '/5',
    detail: r.passage,
    href: dashboardUrl('/dashboard/feedback', { location: issue.location, entry: r.id }),
    sourceId: r.id,
    passage: r.passage,
  }))
  sources.push(...knowledge)
  for (const event of issue.events.slice(0, 4))
    sources.push({
      kind: 'Investigation',
      label: issue.title + ' · ' + event.stage,
      detail: [
        event.at.slice(0, 10),
        event.stage,
        event.total + ' submissions in the saved period',
        event.note,
      ]
        .filter(Boolean)
        .join(' · '),
      href: dashboardUrl('/dashboard/themes', {
        location: issue.location,
        pattern: issue.pattern,
        snapshot: String(event.id),
      }),
    })
  for (const role of roles ?? [])
    sources.push({
      kind: 'Team',
      label: role.name,
      detail: role.responsibilities.slice(0, 380) || 'Workspace role',
      href: '/dashboard/playbook',
      sourceId: role.id,
    })
  for (const plan of plans ?? [])
    sources.push({
      kind: 'Workflow',
      label: plan.dashboard_plan?.title || plan.theme,
      detail:
        (linkedPlan === plan.id
          ? 'Linked corrective plan. '
          : 'Historical category plan; applicability to this specific issue is unverified. ') +
        (plan.dashboard_plan?.recommendation || plan.state.nextAction || ''),
      href: dashboardUrl('/dashboard/playbooks', { location: issue.location, plan: plan.id }),
    })
  for (const prior of issue.investigations.filter((t) => t.id !== thread.id).slice(0, 3)) {
    const turn = checked(
      await scope.admin
        .from('assistant_turns')
        .select('id,status')
        .eq('conversation_id', prior.id)
        .eq('status', 'complete')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    )
    if (turn)
      sources.push({
        kind: 'Investigation',
        label: prior.title,
        detail: 'Earlier investigation completed. Inspect the investigation for its findings.',
        citation:{type:'investigation',id:turn.id,workspace:scope.workspace.id},
        href: '/dashboard/assistant?conversation=' + prior.id,
      })
  }
  const evidence: Evidence = {
    sources,
    metrics: [
      { label: 'Submissions reporting this issue', current: issue.count, previous: issue.prior },
      { label: 'All first-party submissions', current: issue.total, previous: issue.priorTotal },
    ],
  }
  return {
    evidence,
    topics: [{ name: issue.title, key: issue.pattern, concern: issue.count, praise: 0, prior: issue.prior }],
    records: rows.map((r) => ({
      date: r.day,
      rating: r.rating,
      comment: r.passage,
      source: 'nfc',
      location: scope.location?.name ?? '',
    })),
    period: { location: issue.location, start: scope.start, end: scope.end },
    comparison: { start: shiftDay(scope.start, -scope.days), end: shiftDay(scope.start, -1) },
  }
}
