import 'server-only'
import { authorizeTurns } from './evidenceInspection'
import type { AssistantTurn } from './assistantTypes'
import { checked, pilotContext } from './pilot/access'
import { getPlanLimits } from './planLimits'

export const catalog = {
  investigation: {
    name: 'Workspace investigation',
    kind: 'Conversational assistant',
    purpose: 'Investigate operational questions and trace findings to the underlying evidence.',
    trigger: 'An owner asks a question in Ask Replova.',
    tools: 'Scoped retrieval, structured answers and internal plan proposals.',
    sources: 'Customer feedback, performance metrics, procedures, team roles and Playbook history.',
    approval: 'Owner approval to create a plan',
    boundary: 'Read-only investigation until the owner approves a supported action.',
    manage: '/dashboard/assistant',
    action: 'Open Ask Replova',
  },
  feedback: {
    name: 'Feedback analysis',
    kind: 'Background service',
    purpose: 'Identify concerns, praise and urgency in written customer feedback.',
    trigger: 'The scheduled worker claims eligible feedback at enabled locations.',
    tools: 'Structured classification, excerpt validation and a leased result write.',
    sources: 'Written feedback and its source at the location that received it.',
    approval: 'Location setting controls analysis',
    boundary: 'Location allowance, a model budget and bounded retries govern each claim.',
    manage: '/dashboard/settings',
    action: 'Manage feedback settings',
  },
  provider: {
    name: 'Provider coordination',
    kind: 'Approved workflow',
    purpose: 'Coordinate service requests within the owner’s scope, budget and booking window.',
    trigger: 'An authorized Playbook becomes due for its next worker step.',
    tools: 'Provider discovery, quote requests, appointment confirmation and reconciliation.',
    sources: 'Issue snapshot, owner constraints, verified provider capabilities and saved receipts.',
    approval: 'Owner authorization before outreach',
    boundary:
      'Live dispatch requires an enabled location and verified integration. Uncertain outcomes require reconciliation.',
    manage: '/dashboard/playbooks?legacy=1',
    action: 'Open workflow history',
  },
  workflows: {
    name: 'Feedback workflows',
    kind: 'Rule-based automation',
    purpose: 'Turn repeated customer concerns into a traceable internal task.',
    trigger: 'A scheduled or manual check finds enough distinct submissions for an authorized rule.',
    tools: 'Prepare a corrective proposal and create the exact approved internal task.',
    sources: 'Original location feedback, the pinned Business Playbook and current operating policies.',
    approval: 'Per-run approval or a versioned owner grant',
    boundary: 'Only the configured location, procedure and task assignee are authorized.',
    manage: '/dashboard/workflows',
    action: 'Manage workflows',
  },
} as const
export type AgentId = keyof typeof catalog
export type Run = {
  id: string
  input: string
  status: string
  result: string
  href: string
  start: string | null
  end: string | null
  event?: string
  revision?: number
  approval?: string
}
export type AgentState = { id: AgentId; status: string; runs: Run[]; locations: string[] }

export async function operationalAgents() {
  const owner = await pilotContext()
  const sites = owner.locations.filter((l) => l.workspace_id === owner.workspace.id)
  const ids = sites.map((l) => l.id)
  const names = sites.map((l) => l.name)
  const admin = owner.admin
  const paid = getPlanLimits(owner.account.plan).sentiment && Boolean(owner.account.auth_user_id)
  const [settings, feedback, events, turns, executions] = await Promise.all([
    ids.length
      ? admin
          .from('tap_analysis_locations')
          .select('location_id,enabled,remaining_claims')
          .in('location_id', ids)
          .then(checked)
      : [],
    ids.length
      ? admin
          .from('tap_feedback')
          .select(
            'id,location_id,comment,created_at,analysis_status,analysis_started_at,analysis_finished_at,attempts,sentiment',
          )
          .in('location_id', ids)
          .eq('is_test', false)
          .gt('attempts', 0)
          .order('analysis_started_at', { ascending: false, nullsFirst: false })
          .order('created_at', { ascending: false })
          .limit(25)
          .then(checked)
      : [],
    ids.length
      ? admin
          .from('issue_activity')
          .select(
            'id,run_id,created_at,detail,revision,issue_playbooks!inner(theme,location_id,category_id,is_test,created_at)',
          )
          .in('issue_playbooks.location_id', ids)
          .eq('issue_playbooks.is_test', false)
          .is('issue_playbooks.category_id', null)
          .order('created_at', { ascending: false })
          .limit(25)
          .then(checked)
      : [],
    paid
      ? admin
          .from('assistant_turns')
          .select(
            'id,conversation_id,question,answer,evidence,follow_ups,status,message,created_at,updated_at,assistant_conversations!inner(user_id,workspace_id,archived,location_ids)',
          )
          .eq('assistant_conversations.user_id', owner.account.auth_user_id)
          .eq('assistant_conversations.workspace_id', owner.workspace.id)
          .eq('assistant_conversations.archived', false)
          .containedBy('assistant_conversations.location_ids', ids)
          .order('created_at', { ascending: false })
          .limit(25)
          .then(checked)
      : [],
    ids.length
      ? admin
          .from('workflow_runs')
          .select('id,version,at,corrective_actions!inner(location_id,stage,proposal,revision,updated_at)')
          .in('corrective_actions.location_id', ids)
          .order('at', { ascending: false })
          .limit(25)
          .returns<
            {
              id: string
              version: number
              at: string
              corrective_actions: {
                location_id: string
                stage: string
                proposal: { title: string }
                revision: number
                updated_at: string
              }
            }[]
          >()
          .then(checked)
      : [],
  ])
  const safeTurns = await authorizeTurns(owner, (turns || []) as AssistantTurn[])
  const enabled = (settings ?? []).filter((s) => s.enabled && s.remaining_claims !== 0)
  const target = sites.find((l) => l.id === process.env.PILOT_PROVIDER_LOCATION_ID)
  const agents: AgentState[] = [
    {
      id: 'workflows',
      status: 'Owner-configured',
      locations: names,
      runs: (executions ?? []).map((run) => {
        const action = run.corrective_actions
        return {
          id: run.id,
          input: action.proposal.title,
          start: run.at,
          revision: action.revision,
          end: ['Completed', 'Rejected', 'Canceled'].includes(action.stage) ? action.updated_at : null,
          status: action.stage,
          result: 'Workflow grant v' + run.version,
          href: '/dashboard/workflows?location=' + action.location_id + '&run=' + run.id,
        }
      }),
    },
    {
      id: 'investigation',
      status: paid ? 'On demand' : 'Growth or Agency required',
      locations: names,
      runs: (turns ?? []).map((t, i) => ({
        id: t.id,
        input: t.question,
        start: t.created_at,
        end: ['complete', 'stopped', 'failed'].includes(t.status) ? t.updated_at : null,
        status: t.status,
        approval: safeTurns[i].evidence.result
          ? 'Owner approved · internal plan saved'
          : safeTurns[i].evidence.proposal
            ? 'Proposed · ' + safeTurns[i].evidence.proposal?.theme
            : undefined,
        result: t.message || safeTurns[i].answer.slice(0, 320),
        href: '/dashboard/assistant?conversation=' + t.conversation_id,
      })),
    },
    {
      id: 'feedback',
      status: ids.length
        ? enabled.length + ' of ' + ids.length + ' locations enabled'
        : 'No active locations',
      locations: names,
      runs: (feedback ?? []).map((f) => ({
        id: f.id,
        input: f.comment.slice(0, 220),
        status: f.analysis_status,
        start: f.analysis_started_at,
        end: f.analysis_finished_at,
        result: 'Attempt ' + f.attempts + (f.sentiment ? ' · ' + f.sentiment : ''),
        href: '/dashboard/feedback?range=all&location=' + f.location_id + '&entry=' + f.id,
      })),
    },
    {
      id: 'provider',
      status:
        target &&
        process.env.PILOT_PROVIDER_LIVE === 'true' &&
        process.env.PILOT_PROVIDER_URL?.startsWith('https://') &&
        process.env.PILOT_PROVIDER_TOKEN
          ? 'Configured for ' + target.name
          : 'Live outreach unavailable',
      locations: target ? [target.name] : [],
      runs: (events ?? []).map((e) => {
        const book = Array.isArray(e.issue_playbooks) ? e.issue_playbooks[0] : e.issue_playbooks
        return {
          id: String(e.id),
          revision: e.revision,
          input: book.theme,
          status: 'Recorded step',
          event: e.created_at,
          start: book.created_at,
          end: null,
          result: String(e.detail?.reason || e.detail?.status || 'Workflow revision ' + e.revision),
          href: '/dashboard/playbooks/' + e.run_id,
        }
      }),
    },
  ]
  return { agents, preferenceKey: 'replova.agents.' + owner.account.id + '.' + owner.workspace.id }
}
