import Link from 'next/link'
import { randomUUID } from 'node:crypto'
import { statusText } from '@/lib/pilot/workflow'
import { notFound } from 'next/navigation'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { DirectoryViews } from '@/components/dashboard/workspace/WorkspaceDirectory'
import { Card, styles } from '@/components/dashboard/workspace/ViewParts'
import {
  actionPath,
  actionSeed,
  actionStages,
  approval,
  execution,
  readCorrectiveAction,
  type CorrectiveAction,
} from '@/lib/correctiveActions'
import { checked } from '@/lib/pilot/access'
import { teamDirectory } from '@/lib/workspaceTeam'
import { dashboardUrl, workspaceScope } from '@/lib/workspaceFeedback'
import type { Query } from '@/lib/pilot/feedback'
import { ActionDetail, Sources } from './ActionDetail'
import { ProposalForm } from './ProposalForm'
import { createAction } from './actions'
import css from './Actions.module.css'

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const q = await searchParams
  const scope = await workspaceScope({ location: q.location || (q.id ? 'all' : undefined) })
  const link = (change: Query) => dashboardUrl(actionPath, q, change)
  const notice = q.notice && (
    <p role="status" className={css.notice}>
      {q.notice}
    </p>
  )
  if (q.new === '1' && !scope.location && !q.thread)
    return (
      <div className={styles.view}>
        <EditorialTitle level={1} lead="Choose a" accent="location" />
        <Card title="Location for this proposal">
          <div className={css.stack}>
            {scope.locations.map((site) => (
              <Link key={site.id} href={link({ location: site.id })}>
                {site.name} →
              </Link>
            ))}
            {!scope.locations.length && <Link href="/dashboard">Set up a location</Link>}
          </div>
        </Card>
      </div>
    )
  if (q.id)
    return (
      <div className={styles.view}>
        {notice}
        <ActionDetail scope={scope} a={await readCorrectiveAction(scope, q.id)} />
      </div>
    )
  if (q.new === '1' && (scope.location || q.thread)) {
    const seed = await actionSeed(q)
    const people = await teamDirectory(seed.scope)
    return (
      <div className={styles.view}>
        {notice}
        <Link className={css.back} href={dashboardUrl(actionPath, { location: seed.location.id })}>
          ← Corrective actions
        </Link>
        <header className={css.head}>
          <div>
            <EditorialTitle level={1} lead="New corrective" accent="action" />
            <p>
              {seed.location.name} · {seed.origin.kind} · {seed.origin.label}
            </p>
          </div>
        </header>
        <div className={css.layout}>
          <Card title="Draft proposal">
            <div className={css.stack}>
              <ProposalForm
                proposal={seed.proposal}
                people={people}
                action={createAction.bind(null, q, randomUUID(), seed.guidanceVersion)}
                label="Save draft"
              />
            </div>
          </Card>
          <Sources sources={seed.sources} />
        </div>
      </div>
    )
  }
  const queue = q.stage || ''
  if (queue && !actionStages.includes(queue) && queue !== 'Assigned') notFound()
  const page = Math.max(1, Math.min(100000, Number.parseInt(q.page || '1') || 1))
  let query = scope.admin
    .from('corrective_actions')
    .select('id,location_id,origin,stage,proposal,pattern,completed_at', { count: 'exact' })
    .in('location_id', scope.ids)
  if (queue === 'Assigned')
    query = query.neq('proposal->>person', '').in('stage', ['Approved', 'In progress', 'Blocked'])
  else if (queue) query = query.eq('stage', queue)
  if (q.pattern) query = query.eq('pattern', q.pattern)
  if (q.plan) query = query.eq('origin->>plan', q.plan)
  const [response, existing] = await Promise.all([
    scope.ids.length
      ? query
          .order('updated_at', { ascending: false })
          .order('id')
          .range((page - 1) * 30, page * 30 - 1)
      : { data: [], count: 0, error: null },
    scope.ids.length && !queue && !q.pattern && !q.plan && page === 1
      ? scope.admin
          .from('issue_playbooks')
          .select('id,location_id,theme,dashboard_plan,state')
          .in('location_id', scope.ids)
          .eq('is_test', false)
          .is('archived_at', null)
          .order('created_at', { ascending: false })
          .limit(5)
          .then(checked)
      : [],
  ])
  const rows = checked(response) as CorrectiveAction[],
    count = response.count || 0
  return (
    <div className={styles.view}>
      {notice}
      <header className={css.head}>
        <div>
          <EditorialTitle level={1} lead="Corrective" accent="actions" />
          <p>Review proposals, assign work and measure what changes at each location.</p>
        </div>
        {scope.locations.length > 0 && (
          <Link
            className={styles.button + ' ' + styles.primary}
            href={dashboardUrl(actionPath, {
              new: '1',
              location: scope.location?.id || 'all',
              pattern: q.pattern,
              plan: q.plan,
            })}
          >
            New action
          </Link>
        )}
      </header>
      <DirectoryViews label="Corrective action queues" views={[
        ['', 'All actions'], ['Awaiting approval', 'Needs approval'], ['Assigned', 'Assigned'],
        ['Monitoring', 'Monitoring'], ['Completed', 'Completed'],
      ].map(([stage,label]) => ({
        href: link({ stage, page: undefined }), label, current: queue === stage,
      }))} />
      <form className={css.filters}>
        <label>
          Location
          <select name="location" defaultValue={scope.location?.id || 'all'}>
            <option value="all">All locations</option>
            {scope.locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Action queue
          <select name="stage" defaultValue={queue}>
            <option value="">All actions</option>
            {['Assigned', ...actionStages].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {q.pattern && <input type="hidden" name="pattern" value={q.pattern} />}{' '}
        {q.plan && <input type="hidden" name="plan" value={q.plan} />}
        <button className={styles.button}>Apply filters</button>
        {(q.pattern || q.plan) && (
          <Link href={dashboardUrl(actionPath, { location: q.location })}>Clear origin filter</Link>
        )}
      </form>
      <section aria-label="Corrective action queue">
        {rows.length ? (
          <ul className={css.actionQueue}>
            {rows.map(action => (
              <li key={action.id}>
                <article>
                  <header>
                    <small>{scope.locations.find(location => location.id === action.location_id)?.name} · {action.proposal.priority}</small>
                    <span className={css.actionStage} data-stage={action.stage}>{action.stage}</span>
                  </header>
                  <h2><Link href={dashboardUrl(actionPath, { id: action.id, location: action.location_id })}>{action.proposal.title}</Link></h2>
                  <p>{action.origin.label}</p>
                  <dl>
                    <div><dt>Assignee</dt><dd>{action.proposal.assignee}</dd></div>
                    <div><dt>Approval</dt><dd>{approval(action.stage)}</dd></div>
                    <div><dt>Execution</dt><dd>{execution(action.stage)} · {action.proposal.method}</dd></div>
                    <div><dt>Due</dt><dd>{action.proposal.due || '—'}</dd></div>
                    <div><dt>Outcome</dt><dd>{
                      action.stage === 'Monitoring' ? 'Collecting feedback' :
                        action.stage === 'Completed' ? (action.pattern ? 'Reviewed' : 'Result recorded') :
                          action.pattern ? 'Planned' : 'Task completion'
                    }</dd></div>
                  </dl>
                </article>
              </li>
            ))}
          </ul>
        ) : (
          <div className={css.stack}>
            <h3>{queue || q.pattern || q.plan ? 'No matching actions' : 'No corrective actions yet'}</h3>
            <p>
              {scope.ids.length
                ? 'Create a proposal here or start from supporting feedback, an investigation or a procedure.'
                : 'Create an active location to begin.'}
            </p>
          </div>
        )}
        {(page > 1 || count > 30) && (
          <nav className={css.filters}>
            {page > 1 && <Link href={link({ page: String(page - 1) })}>Previous</Link>} Page {page}{' '}
            {count > page * 30 && <Link href={link({ page: String(page + 1) })}>Next</Link>}
          </nav>
        )}
      </section>
      {!!existing?.length && (
        <details className={css.legacy} data-disclosure>
          <summary>Recent corrective playbooks</summary>
          {existing.map((book) => (
            <p key={book.id}>
              <Link
                href={dashboardUrl('/dashboard/playbooks', { location: book.location_id, plan: book.id })}
              >
                {book.dashboard_plan.title || book.theme}
              </Link>{' '}
              · {statusText(book.state)}
            </p>
          ))}
        </details>
      )}
      <p className={css.footer}>
        <Link href={dashboardUrl('/dashboard/playbooks', { location: q.location, view:'plans' })}>
          Existing corrective playbooks ↗
        </Link>{' '}
        ·{' '}
        <Link href={dashboardUrl('/dashboard/playbooks', { legacy: '1', location: q.location })}>
          Workflow history ↗
        </Link>
      </p>
    </div>
  )
}
