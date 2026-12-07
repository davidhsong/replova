import 'server-only'
import { ratingTotals } from './workspaceRatings'
import {issueInvestigation} from './issueInvestigation'
import { knowledgeMatches } from './businessKnowledge'
import type { Conversation, Evidence, Source } from './assistantTypes'
import { checked } from './pilot/access'
import { statusText } from './pilot/workflow'
import { dashboardUrl, feedbackPage, shiftDay, workspaceScope, workspaceSummary } from './workspaceFeedback'
import { assistantOwner, ownedThreads } from './assistantStore'
import { isWorkspaceRosterRequest, orderTitleOptions, workspaceRosterMarkdown } from './teamHierarchy'
import { teamDirectory, teamHierarchySettings, teamOptions } from './workspaceTeam'
import { retrieveContext } from './workspaceContext'

type Owner = Awaited<ReturnType<typeof assistantOwner>>
const filler = new Set(
  'what when why have has could would does did the for that our should with during there list who works working about from should would could most common create action plan investigate this week last since please customers customer problems complaints tell business procedures policies show team roles employees corrective actions feedback recurring improved improvement'.split(
    ' ',
  ),
)

function searchWords(question: string) {
  return [...new Set(question.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [])]
    .filter((word) => !filler.has(word))
    .slice(0, 4)
}

export async function retrieveEvidence(owner: Owner, thread: Conversation, question: string) {
  const q = { location: thread.location_id ?? 'all', start: thread.start_day, end: thread.end_day }
  // The saved period has already been validated. Preserve all-time and investigation bounds on every turn.
  const scope = { ...(await workspaceScope(q, owner, true)), ids: thread.location_ids }
  if(thread.issue_pattern) {
    const [investigation, imported] = await Promise.all([issueInvestigation(scope,thread), retrieveContext(owner, question)])
    investigation.evidence.sources?.unshift(...imported)
    return {...investigation,directoryAnswer:undefined}
  }
  const comparison = { start: shiftDay(scope.start, -scope.days), end: shiftDay(scope.start, -1) }
  if (isWorkspaceRosterRequest(question)) {
    const [people, options, settings] = await Promise.all([
      teamDirectory(owner),
      teamOptions(owner),
      teamHierarchySettings(owner),
    ])
    const titles = orderTitleOptions(
      options.filter((o) => o.kind === 'title'),
      settings.manual,
    )
    const evidence: Evidence = {
      sources: [
        {
          kind: 'Team',
          label: 'Team directory',
          detail: people.length + ' active members',
          href: '/dashboard/team',
        },
        ...people.map(person=>({kind:'Team' as const,label:person.display_name,detail:person.job_title || 'Team member',href:'/dashboard/team?member='+person.id})),
      ],
    }
    return {
      directoryAnswer: workspaceRosterMarkdown(people, titles, id=>people.findIndex(p=>p.id===id)+2),
      evidence,
      records: [],
      topics: [],
      period: q,
      comparison,
    }
  }
  const [summary, page] = await Promise.all([workspaceSummary(scope), feedbackPage(scope, 0, 6)])
  const words = searchWords(question)
  const ranked = [...summary.topics].sort((a, b) => b.concern - a.concern)
  const linked = thread.feedback_id
    ? (await feedbackPage({ ...scope, q: { entry: thread.feedback_id } }, 0, 1)).rows[0]
    : undefined
  if (thread.feedback_id && !linked) throw new Error('Linked feedback is unavailable in this conversation.')
  const matching =
    ranked.find((t) =>
      linked?.themes.some((mention) => mention.key === t.key && mention.polarity !== 'praise'),
    ) ?? ranked.find((t) => words.some((w) => t.name.toLowerCase().includes(w)))
  const theme = matching ?? ranked.find((t) => t.concern > 0)
  const concerned = Boolean(
    theme && (linked || /complain|concern|recurr|problem|issue|action plan/i.test(question)),
  )
  const entries =
    concerned && theme
      ? await feedbackPage({ ...scope, q: { theme: theme.key, polarity: 'concern' } }, 0, 6)
      : page
  const evidenceRows = linked
    ? [linked, ...entries.rows.filter((r) => r.id !== linked.id)].slice(0, 6)
    : entries.rows
  const current = ratingTotals(summary.days.filter((d) => d.day >= scope.start && d.day <= scope.end))
  const previous = ratingTotals(summary.days.filter((d) => d.day < scope.start))
  const metrics = [
    ['Responses', 'count'],
    ['4–5 star ratings', 'high'],
    ['1–2 star ratings', 'low'],
  ] as const
  const sources: Source[] = [
    {
      kind: 'Metric',
      label: 'Customer experience',
      detail: page.total + ' responses in the selected period',
      href: dashboardUrl('/dashboard', q),
    },
  ]
  const evidence: Evidence = {
    sources,
    metrics: metrics.map(([label, key]) => ({
      label,
      current: current[key],
      previous: previous[key],
    })),
  }
  evidence.metrics?.push({ label: 'Average rating',
    current: current.average === null ? null : Math.round(current.average * 100) / 100,
    previous: previous.average === null ? null : Math.round(previous.average * 100) / 100 })
  const records = evidenceRows.map((row) => {
    const item = {
      kind: 'Feedback' as const,
      label:
        row.location +
        ' · ' +
        (row.original_review_date ?? row.created_at).slice(0, 10) +
        ' · ' +
        row.rating +
        '/5',
      detail: row.comment.slice(0, 360) || 'Rating without a comment',
      href: dashboardUrl('/dashboard/feedback', { ...q, location: row.location_id, entry: row.id }),
    }
    sources.push(item)
    return {
      source: row.source ?? 'nfc',
      date: row.original_review_date ?? row.created_at,
      rating: row.rating,
      comment: item.detail,
      location: row.location,
    }
  })
  const auto = thread.focus === 'auto'
  const knowledge =
    thread.focus === 'knowledge' ||
    (auto && /procedure|policy|guideline|investigat|plan|standard|handoff/i.test(question))
  const actions =
    thread.focus === 'actions' ||
    (auto && /workflow|investigat|plan|action|improv|since|last fix/i.test(question))
  const team =
    thread.focus === 'team' || (auto && /employee|staff|team|roles?|schedule|responsib/i.test(question))
  const terms = [...new Set([...words, ...(concerned && theme ? searchWords(theme.name) : [])])].slice(0, 6)
  if (
    (auto || thread.focus === 'actions') &&
    /previous investigation|past investigation|historical investigation|prior investigation|last investigation|investigated before|investigation history/i.test(
      question,
    )
  ) {
    const candidates =
      checked(
        await ownedThreads(owner)
          .neq('id', thread.id)
          .containedBy('location_ids', scope.ids)
          .lte('end_day', scope.end)
          .order('updated_at', { ascending: false })
          .limit(12)
          .returns<Conversation[]>(),
      ) ?? []
    if (candidates.length) {
      const prior =
        checked(
          await owner.admin
            .from('assistant_turns')
            .select('id,conversation_id,question,created_at,result:evidence->result')
            .in(
              'conversation_id',
              candidates.map((c) => c.id),
            )
            .eq('status', 'complete')
            .order('created_at', { ascending: false })
            .limit(30),
        ) ?? []
      const seen = new Set<string>()
      const matchScore = (questionText: string) =>
        terms.filter((w) => questionText.toLowerCase().includes(w)).length
      for (const turn of prior.sort((a, b) => matchScore(b.question) - matchScore(a.question))) {
        const c = candidates.find((c) => c.id === turn.conversation_id)
        if (!c || seen.has(c.id)) continue
        seen.add(c.id)
        sources.push({
          kind: 'Investigation',
          label: c.title,
          citation:{type:'investigation',id:turn.id,workspace:owner.workspace.id},
          detail: [
            turn.question.slice(0, 220),
            c.start_day + ' – ' + c.end_day,
            turn.result ? 'A corrective plan was saved.' : 'Saved conversation turn.',
            'Historical investigation. Reopen to review its authorized findings.',
          ].join(' · '),
          href: dashboardUrl('/dashboard/assistant', { conversation: c.id }),
        })
        if (seen.size === 3) break
      }
    }
  }
  if (auto || knowledge || actions)
    sources.push(
      ...(await knowledgeMatches(
        owner,
        scope.ids.length === 1 ? scope.ids[0] : null,
        [question, theme?.name].filter(Boolean).join(' '),
      )),
    )
  if (auto || knowledge || actions) sources.unshift(...await retrieveContext(owner, question))
  if (actions && scope.ids.length) {
    const books =
      checked(
        await owner.admin
          .from('issue_playbooks')
          .select('id,theme,location_id,state,category_id,owner_context,dashboard_plan,created_at')
          .in('location_id', scope.ids)
          .eq('is_test', false)
          .is('archived_at', null)
          .lt('created_at', shiftDay(scope.end, 1))
          .order('created_at', { ascending: false })
          .limit(16),
      ) ?? []
    const relevant = books
      .sort(
        (a, b) =>
          Number(terms.some((t) => b.theme.toLowerCase().includes(t))) -
          Number(terms.some((t) => a.theme.toLowerCase().includes(t))),
      )
      .slice(0, 3)
    for (const book of relevant) {
      const events =
        checked(
          await owner.admin
            .from('issue_activity')
            .select('revision,created_at,detail')
            .eq('run_id', book.id)
            .lt('created_at', shiftDay(scope.end, 1))
            .order('revision', { ascending: false })
            .limit(2),
        ) ?? []
      const followup = checked(
        await owner.admin.rpc('tap_feedback_trend', { p_location: book.location_id, p_run: book.id }),
      )
      const mode = book.category_id
        ? 'Evidence plan (service activity is simulated)'
        : book.state.authorized
          ? 'Owner authorization recorded'
          : 'Workflow awaiting owner direction'
      const trend = followup?.status
        ? 'Latest follow-up assessment: ' +
          followup.status +
          ' (' +
          followup.matches +
          '/' +
          followup.total +
          ' matching visits).'
        : ''
      sources.push({
        kind: 'Workflow',
        label: book.theme,
        citation:{type:'workflow',id:book.id,location:book.location_id,version:events[0]?.revision},
        href: '/dashboard/playbooks/' + book.id,
        detail: [
          mode,
          statusText(book.state),
          book.dashboard_plan?.title,
          book.dashboard_plan?.owner && 'Assigned to ' + book.dashboard_plan.owner,
          book.dashboard_plan?.due && 'Due ' + book.dashboard_plan.due,
          book.dashboard_plan?.recommendation?.slice(0, 240),
          String(book.owner_context ?? '').slice(0, 180),
          trend,
          ...events.map(
            (e) =>
              e.created_at.slice(0, 10) +
              ' · ' +
              String(e.detail?.status ?? e.detail?.reason ?? 'Recorded update').slice(0, 120),
          ),
        ]
          .filter(Boolean)
          .join(' · '),
      })
    }
  }
  if (team) {
    let query = owner.admin
      .from('playbook_people')
      .select('id,display_name,job_title,department,responsibilities')
      .eq('workspace_id', owner.workspace.id)
      .eq('active', true)
    const names = words.filter(
      (w) => !['schedule', 'work', 'person', 'members', 'list', 'who', 'our', 'available'].includes(w),
    )
    if (names.length)
      query = query.or(
        names
          .flatMap((w) => ['display_name', 'job_title', 'department'].map((f) => f + '.ilike.%' + w + '%'))
          .join(','),
      )
    const people =
      checked(
        await query.order('is_workspace_owner', { ascending: false }).order('display_name').limit(12),
      ) ?? []
    for (const person of people)
      sources.push({
        kind: 'Team',
        label: person.display_name,
        detail: [person.job_title, person.department, person.responsibilities]
          .filter(Boolean)
          .join(' · ')
          .slice(0, 260),
        href: '/dashboard/team?member=' + person.id,
      })
  }
  if (
    theme?.concern &&
    /action plan|create.*plan|corrective action|address first|propose.*action/i.test(question)
  ) {
    const site = entries.rows[0]
    if (site) {
      const local = await feedbackPage(
        { ...scope, ids: [site.location_id], q: { theme: theme.key, polarity: 'concern' } },
        0,
        1,
      )
      if (local.total && !sources.some((s) => s.conflict))
        evidence.proposal = {
          theme: theme.name,
          key: theme.key,
          location: site.location_id,
          locationName: site.location,
          feedbackUrl: dashboardUrl('/dashboard/feedback', {
            ...q,
            location: site.location_id,
            theme: theme.key,
            polarity: 'concern',
          }),
          issueUrl: dashboardUrl('/dashboard/themes', { ...q, location: site.location_id, theme: theme.key }),
          count: local.total,
        }
    }
  }
  return {
    evidence,
    records,
    topics: ranked.slice(0, 8),
    period: q,
    comparison,
  }
}
