import { SavedSources } from '@/components/dashboard/evidence/SavedSources'
import { CitationButton } from '@/components/dashboard/evidence/CitationButton'
import Link from 'next/link'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { Card } from '@/components/dashboard/workspace/ViewParts'
import { FormButton } from '@/components/dashboard/workspace/FormButton'
import type { Source } from '@/lib/assistantTypes'
import { actionPath, approval, type CorrectiveAction, type Sample } from '@/lib/correctiveActions'
import { dashboardUrl, shiftDay, type WorkspaceScope } from '@/lib/workspaceFeedback'
import { teamDirectory } from '@/lib/workspaceTeam'
import { localDay } from '@/lib/pilot/workflow'
import { checked } from '@/lib/pilot/access'
import { isUuid } from '@/lib/playbook'
import { changeAction } from './actions'
import { ProposalForm } from './ProposalForm'
import css from './Actions.module.css'

export function Sources({ sources }: { sources: Source[] }) {
  return (
    <Card title="Supporting sources">
      <div className={css.stack}>
        <SavedSources sources={sources} />
        {!sources.length && (
          <p>No matching feedback or approved guidance was available when this proposal was prepared.</p>
        )}
      </div>
    </Card>
  )
}
function measure(s: Sample) {
  return (
    s.matches +
    ' of ' +
    s.total +
    ' submissions' +
    (s.total ? ' (' + ((s.matches * 100) / s.total).toFixed(1) + '%)' : '')
  )
}
export async function ActionDetail({ a, scope }: { a: CorrectiveAction; scope: WorkspaceScope }) {
  const site = scope.locations.find((l) => l.id === a.location_id)!
  const p = a.proposal
  const grant = isUuid(a.origin.workflow) ? dashboardUrl('/dashboard/workflows', {
    location: a.location_id, rule: a.origin.workflow,
  }) : undefined
  const mutate = (op: string) => changeAction.bind(null, a.location_id, a.id, a.revision, op)
  const editable =
    !a.started_at &&
    ['Draft', 'Awaiting approval', 'Changes requested', 'Approved', 'Blocked'].includes(a.stage)
  const today = localDay(site.pilot_timezone)
  const first = a.completed_at ? shiftDay(localDay(site.pilot_timezone, new Date(a.completed_at)), 1) : null
  const last = first ? shiftDay(first, p.days - 1) : null
  const [events, people, task, sample] = await Promise.all([
    scope.admin
      .from('corrective_action_events')
      .select('revision,stage,operation,note,proposal,at,executor')
      .eq('action_id', a.id)
      .order('revision', { ascending: false })
      .limit(100)
      .then(checked),
    editable && !grant ? teamDirectory(scope) : [],
    a.task_id
      ? scope.admin
          .from('playbook_tasks')
          .select('title,status')
          .eq('workspace_id', scope.workspace.id)
          .eq('id', a.task_id)
          .maybeSingle()
          .then(checked)
      : null,
    a.pattern && first && last && !a.outcome && today >= first
      ? scope.admin
          .rpc('corrective_sample', {
            p_location: a.location_id,
            p_pattern: a.pattern,
            p_start: first,
            p_end: last < today ? last : today,
          })
          .then(checked)
      : null,
  ])
  const after: Sample | null = a.outcome || sample
  function control(op: string, label: string, reason?: string) {
    return (
      <form action={mutate(op)} className={css.control}>
        {reason && (
          <label>
            {reason}
            <input name="note" required minLength={3} maxLength={1200} />
          </label>
        )}
        <FormButton requireHydration primary={['submit', 'approve', 'start', 'complete', 'review outcome'].includes(op)}>
          {label}
        </FormButton>
      </form>
    )
  }
  return (
    <>
      <Link className={css.back} href={dashboardUrl(actionPath, { location: a.location_id })}>
        ← Corrective actions
      </Link>
      <header className={css.head}>
        <div>
          <EditorialTitle
            level={1}
            lead={p.title.split(' ')[0]}
            accent={p.title.split(' ').slice(1).join(' ')}
          />
          <p>
            {site.name} · {a.stage} · {p.priority} priority
          </p>
        </div>
      </header>
      <div className={css.layout}>
        <div className={css.column}>
          <Card title="Action brief">
            <div className={css.stack}>
              <div>
                <h3>Problem</h3>
                <p>{p.problem}</p>
              </div>
              <div>
                <h3>Proposed improvement and execution steps</h3>
                <p className={css.lines}>{p.steps}</p>
              </div>
              <div>
                <h3>Expected impact</h3>
                <p>{p.impact}</p>
              </div>
              <div>
                <h3>Success criteria</h3>
                <p>{p.success}</p>
              </div>
              <p>
                {p.assignee} · {p.method}
                {p.due && ' · Due ' + p.due}
              </p>
              {editable && !grant && (
                <details>
                  <summary>Edit proposal</summary>
                  <p>Saving changes returns this proposal to draft for fresh approval.</p>
                  <ProposalForm proposal={p} people={people} action={mutate('edit')} label="Save revision" />
                </details>
              )}
            </div>
          </Card>
          <Card title="Approval and execution">
            <div className={css.stack}>
              <p>
                Owner approval · {approval(a.stage)} · Revision {a.revision}
              </p>
              {grant && <div>
                <Link href={grant}>Inspect workflow grant v{a.origin.workflowVersion}</Link>
                {!a.started_at && <p>The scheduler can create the assigned task after approval. To change its instructions, review the playbook and authorize a new grant.</p>}
              </div>}
              {['Draft', 'Changes requested'].includes(a.stage) && control('submit', 'Submit for approval')}
              {a.stage === 'Awaiting approval' && (
                <>
                  {control('approve', 'Approve proposal')}
                  {control('request changes', 'Request changes', 'Changes needed')}
                  {control('reject', 'Reject proposal', 'Reason for rejection')}
                </>
              )}
              {a.stage === 'Approved' &&
                control(
                  'start',
                  p.method === 'Create internal task'
                    ? 'Create assigned task'
                    : p.method === 'Recommendation'
                      ? 'Begin recommendation review'
                      : 'Start human task',
                )}
              {task && (
                <p>
                  Internal task · {task.title} · {task.status.replaceAll('_', ' ')} ·{' '}
                  <Link href="/dashboard/playbook?view=tasks">Open task directory ↗</Link>
                </p>
              )}
              {a.stage === 'Blocked' && events?.[0]?.note && <p role="status">{events[0].note}</p>}
              {a.started_at && p.method === 'Create internal task' && !task && (
                <p>The linked task is unavailable. Record a blocker and review the task directory.</p>
              )}
              {a.stage === 'In progress' && (
                <>
                  {(p.method !== 'Create internal task' || task?.status === 'done') &&
                    control(
                      'complete',
                      'Record completion',
                      p.method === 'Recommendation' ? 'Review result' : 'Execution result',
                    )}
                  {control('block', 'Record blocker', 'Reason work cannot proceed')}
                </>
              )}
              {a.stage === 'Blocked' &&
                a.started_at &&
                control('resume', 'Resume work', 'How the blocker was resolved')}
              {editable && control('cancel', 'Cancel unexecuted action')}
            </div>
          </Card>
          <Card title="Measured outcome">
            <div className={css.stack}>
              {a.started_at && (
                <p>
                  Started {a.started_at.slice(0, 10)}
                  {a.completed_at &&
                    ' · Completed ' +
                      a.completed_at.slice(0, 10) +
                      ' · ' +
                      Math.floor((Date.parse(a.completed_at) - Date.parse(a.started_at)) / 86400000) +
                      ' elapsed days'}
                </p>
              )}
              {a.pattern ? (
                <>
                  <p>
                    Compare {p.days} complete local days before execution with {p.days} days following
                    completion.
                  </p>
                  {a.baseline && (
                    <div>
                      <h3>Before execution</h3>
                      <p>
                        {measure(a.baseline)} · {a.baseline.start} – {a.baseline.end}
                      </p>
                    </div>
                  )}
                  {first && (
                    <div>
                      <h3>After completion</h3>
                      <p>
                        {after ? measure(after) : 'Awaiting feedback'} · {first} – {last}
                      </p>
                    </div>
                  )}
                  {after && (
                    <p>
                      {Math.min(a.baseline?.total || 0, after.total) < 20 ? 'Limited sample. ' : ''}
                      {after.pending || a.baseline?.pending ? 'Some feedback still needs analysis. ' : ''}
                      These rates describe reported experiences. Other changes may also affect them.
                    </p>
                  )}
                  {a.stage === 'Monitoring' &&
                    last &&
                    today > last &&
                    control('review outcome', 'Save outcome review', 'Interpretation and next steps')}
                </>
              ) : (
                <p>
                  Execution result and elapsed time are tracked for this action. Complaint-rate comparisons
                  require a linked recurring issue.
                </p>
              )}
            </div>
          </Card>
        </div>
        <aside className={css.column}>
          <Card title="Origin">
            <div className={css.stack}>
              <p>
                {a.origin.kind} ·{' '}
                {a.origin.href ? <Link href={a.origin.href}>{a.origin.label} ↗</Link> : a.origin.label}
              </p>
              {a.origin.pattern && a.origin.kind !== 'Recurring issue' && (
                <Link
                  href={dashboardUrl('/dashboard/themes', {
                    location: a.location_id,
                    pattern: a.origin.pattern,
                    start: a.origin.start,
                    end: a.origin.end,
                  })}
                >
                  Open recurring issue ↗
                </Link>
              )}
              {a.origin.plan && (
                <Link href={'/dashboard/playbooks/' + a.origin.plan}>
                  Open workflow and provider authorizations ↗
                </Link>
              )}
            </div>
          </Card>
          <Sources sources={a.sources} />
          <CitationButton citation={{type:"action",id:a.id,version:a.revision}}>Inspect action revision</CitationButton>
          <Card title="Activity timeline">
            <div className={css.stack}>
              {events?.map((e) => (
                <details key={e.revision}>
                  <summary>
                    {e.stage} · Revision {e.revision}
                  </summary>
                  <small>
                    {e.at.slice(0, 10)} · {e.executor==='workflow'?'Workflow':'Owner'} · {e.operation}
                  </small>
                  {e.note && <p>{e.note}</p>}
                  <p>
                    {e.proposal.title} · {e.proposal.assignee}
                  </p>
                  <p>{e.proposal.steps}</p>
                  <p>{e.proposal.success}</p>
                </details>
              ))}
            </div>
          </Card>
        </aside>
      </div>
    </>
  )
}
