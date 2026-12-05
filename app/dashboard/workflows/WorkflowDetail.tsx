import { RecordPanel } from '@/components/dashboard/workspace/WorkspaceDirectory'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { Card, styles } from '@/components/dashboard/workspace/ViewParts'
import { FormButton } from '@/components/dashboard/workspace/FormButton'
import { CitationButton } from '@/components/dashboard/evidence/CitationButton'
import { SavedSources } from '@/components/dashboard/evidence/SavedSources'
import { readCorrectiveAction } from '@/lib/correctiveActions'
import { checked } from '@/lib/pilot/access'
import { dashboardUrl, type WorkspaceScope } from '@/lib/workspaceFeedback'
import { manageWorkflow } from './actions'
import type { Rule } from './WorkflowEditor'
import css from '../corrective-actions/Actions.module.css'
import layout from './Workflows.module.css'

const path = '/dashboard/workflows'
function stamp(at: string, zone: string) {
  return new Date(at).toLocaleString('en-US', { timeZone: zone, dateStyle: 'medium', timeStyle: 'short' })
}
export async function RuleDetail({ scope, rule: r }: { scope: WorkspaceScope; rule: Rule }) {
  const site = scope.locations.find((l) => l.id === r.location_id)!
  const [versions, runs, errors] = await Promise.all([
    scope.admin
      .from('workflow_versions')
      .select('version,enabled,approval,proposal,at,actor,minimum')
      .eq('rule_id', r.id)
      .order('version', { ascending: false })
      .limit(20)
      .then(checked),
    scope.admin
      .from('workflow_runs')
      .select('id,at,version,corrective_actions!inner(stage)')
      .eq('rule_id', r.id)
      .order('at', { ascending: false })
      .limit(25)
      .returns<{ id: string; at: string; version: number; corrective_actions: { stage: string } }[]>()
      .then(checked),
    scope.admin
      .from('workflow_events')
      .select('id,at,step,detail')
      .eq('rule_id', r.id)
      .in('step', ['Blocked', 'Retry scheduled'])
      .order('id', { ascending: false })
      .limit(10)
      .then(checked),
  ])
  if (!versions?.length || !runs || !errors) notFound()
  const grant = versions[0]
  const form = manageWorkflow.bind(null, site.id, r.id, r.version)
  return (
    <>
      <Link className={css.back} href={dashboardUrl(path, { location: site.id })}>
        ← Workflows
      </Link>
      <header className={css.head}>
        <div>
          <EditorialTitle
            level={1}
            lead={r.title.split(' ')[0]}
            accent={r.title.split(' ').slice(1).join(' ')}
          />
          <p>
            {site.name} · Grant v{r.version} · {!r.enabled ? 'Paused' : r.due_at ? 'Active' : 'Blocked'}
          </p>
        </div>
        <Link
          className={styles.button}
          href={dashboardUrl(path, { location: site.id, rule: r.id, edit: '1' })}
        >
          Configure grant
        </Link>
      </header>
      <div className={css.layout}>
        <div className={css.column}>
          <Card title="Execution policy">
            <div className={css.stack}>
              <div>
                <h3>Trigger</h3>
                <p>
                  {r.minimum} distinct submissions about {r.issue_title.toLowerCase()} within 14 local
                  calendar days.
                </p>
              </div>
              <div>
                <h3>Allowed task</h3>
                <p className={css.lines}>{grant.proposal.steps}</p>
                <CitationButton
                  citation={{
                    type: 'procedure',
                    id: r.procedure_id,
                    version: r.procedure_version,
                    location: site.id,
                  }}
                >
                  Inspect playbook v{r.procedure_version}
                </CitationButton>
              </div>
              <div>
                <h3>Approval and monitoring</h3>
                <p>
                  {r.approval === 'Each run'
                    ? 'The workspace owner must approve each proposal.'
                    : 'The owner granted standing authorization for this exact task.'}{' '}
                  After human completion, compare repeat feedback over {grant.proposal.days} days.
                </p>
              </div>
            </div>
          </Card>
          <Card title="Recent executions">
            <div className={css.stack}>
              {runs.length ? (
                runs.map((run) => (
                  <div key={run.id}>
                    <Link href={dashboardUrl(path, { location: site.id, run: run.id })}>
                      {run.corrective_actions.stage} · View execution
                    </Link>
                    <p>
                      <small>
                        {stamp(run.at, site.pilot_timezone)} · Grant v{run.version}
                      </small>
                    </p>
                  </div>
                ))
              ) : (
                <p>
                  No executions recorded. A qualifying group of feedback submissions starts the first run.
                </p>
              )}
            </div>
          </Card>
        </div>
        <RecordPanel label="Scheduler and grant history">
          <Card title="Scheduler">
            <div className={css.stack}>
              <p>{r.result}</p>
              {r.checked_at && <small>Last checked {stamp(r.checked_at, site.pilot_timezone)}</small>}
              {r.due_at && (
                <small>
                  Next eligible check {stamp(r.due_at, site.pilot_timezone)} ({site.pilot_timezone})
                </small>
              )}
              {r.enabled && (
                <div className={css.control}>
                  {r.due_at && (
                    <form action={form}>
                      <input type="hidden" name="operation" value="check" />
                      <FormButton requireHydration>Check now</FormButton>
                    </form>
                  )}
                  <form action={form}>
                    <input type="hidden" name="operation" value="pause" />
                    <FormButton requireHydration>Pause workflow</FormButton>
                  </form>
                </div>
              )}
              {r.enabled && (
                <small>Pausing cancels unstarted proposals. Assigned work keeps its task and history.</small>
              )}
              {errors.map((e) => (
                <p key={e.id}>
                  {e.step} · {e.detail}
                  <br />
                  <small>{stamp(e.at, site.pilot_timezone)}</small>
                </p>
              ))}
            </div>
          </Card>
          <Card title="Grant history">
            <div className={css.stack}>
              {versions.map((v) => (
                <div key={v.version}>
                  <strong>Version {v.version}</strong> · {v.enabled ? v.approval : 'Paused'}
                  <p>
                    <small>
                      {stamp(v.at, site.pilot_timezone)} ·{' '}
                      {v.actor === scope.account.auth_user_id ? scope.account.owner_email : v.actor}
                    </small>
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </RecordPanel>
      </div>
    </>
  )
}

export async function Execution({ scope, id }: { scope: WorkspaceScope; id: string }) {
  const a = await readCorrectiveAction(scope, id)
  const run = checked(await scope.admin.from('workflow_runs').select('*').eq('id', a.id).maybeSingle())
  if (!run) notFound()
  const site = scope.locations.find((s) => s.id === a.location_id)!
  const [grant, steps, decisions] = await Promise.all([
    scope.admin
      .from('workflow_versions')
      .select('minimum,approval,proposal,procedure_version')
      .eq('rule_id', run.rule_id)
      .eq('version', run.version)
      .single()
      .then(checked),
    scope.admin
      .from('workflow_events')
      .select('id,at,step,detail')
      .eq('run_id', a.id)
      .order('id')
      .then(checked),
    scope.admin
      .from('corrective_action_events')
      .select('revision,operation,stage,note,executor,actor,at')
      .eq('action_id', a.id)
      .order('revision')
      .then(checked),
  ])
  if (!grant || !steps || !decisions) notFound()
  const events = [
    ...steps.map((e) => ({ at: e.at, title: e.step, detail: e.detail, by: 'Workflow' })),
    ...decisions.map((e) => ({
      at: e.at,
      title: e.stage,
      detail: e.note,
      by:
        e.executor === 'workflow'
          ? 'Workflow'
          : 'Owner · ' + (e.actor === scope.account.auth_user_id ? scope.account.owner_email : e.actor),
    })),
  ].sort((x, y) => Date.parse(x.at) - Date.parse(y.at))
  return (
    <>
      <Link className={css.back} href={dashboardUrl(path, { location: site.id, rule: run.rule_id })}>
        ← Workflow details
      </Link>
      <header className={css.head}>
        <div>
          <EditorialTitle level={1} lead="Workflow" accent="execution" />
          <p>
            {site.name} · {a.stage} · {stamp(run.at, site.pilot_timezone)}
          </p>
        </div>
        <Link
          className={styles.button + ' ' + styles.primary}
          href={dashboardUrl('/dashboard/corrective-actions', { location: site.id, id: a.id })}
        >
          {a.stage === 'Awaiting approval' ? 'Review proposal' : 'Open corrective action'}
        </Link>
      </header>
      <div className={css.layout}>
        <div className={css.column}>
          <Card title="Execution timeline" description={'Times shown in ' + site.pilot_timezone}>
            <ol className={css.stack + ' ' + layout.timeline}>
              {events.map((event, i) => (
                <li key={i}>
                  <h3>{event.title}</h3>
                  {event.detail && <p>{event.detail}</p>}
                  <small>
                    {stamp(event.at, site.pilot_timezone)} · {event.by}
                  </small>
                </li>
              ))}
            </ol>
          </Card>
        </div>
        <RecordPanel label="Authorized scope and supporting evidence">
          <Card title="Authorized scope">
            <div className={css.stack}>
              <h3>{grant.proposal.title}</h3>
              <p className={css.lines}>{grant.proposal.steps}</p>
              <p>
                Grant v{run.version} · Playbook v{grant.procedure_version} · {grant.approval}
              </p>
              <small>
                {grant.minimum} matching submissions · {run.start_day} through {run.end_day}
              </small>
              <Link
                href={dashboardUrl('/dashboard/themes', {
                  location: site.id,
                  pattern: a.pattern || undefined,
                  start: run.start_day,
                  end: run.end_day,
                })}
              >
                Inspect recurring issue
              </Link>
              {a.task_id && <Link href="/dashboard/playbook?view=tasks">View assigned tasks</Link>}
            </div>
          </Card>
          <Card title="Supporting evidence">
            <div className={css.stack}>
              <SavedSources sources={a.sources} />
            </div>
          </Card>
        </RecordPanel>
      </div>
    </>
  )
}
