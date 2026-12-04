import { randomUUID } from 'node:crypto'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { Card, styles } from '@/components/dashboard/workspace/ViewParts'
import { FormButton } from '@/components/dashboard/workspace/FormButton'
import { checked } from '@/lib/pilot/access'
import type { Query } from '@/lib/pilot/feedback'
import { issueDirectory } from '@/lib/recurringIssues'
import { dashboardUrl, shiftDay, type WorkspaceScope } from '@/lib/workspaceFeedback'
import { manageWorkflow } from './actions'
import css from '../corrective-actions/Actions.module.css'

export type Rule = {
  id: string
  location_id: string
  pattern: string
  issue_title: string
  version: number
  enabled: boolean
  due_at: string | null
  result: string
  minimum: number
  approval: string
  procedure_id: string
  procedure_version: number
  title: string
  checked_at: string | null
}
const path = '/dashboard/workflows'
export async function WorkflowEditor({
  scope,
  rule,
  q,
}: {
  scope: WorkspaceScope
  rule: Rule | null
  q: Query
}) {
  const site = scope.location
  if (!site)
    return (
      <Card title="Choose a location">
        <div className={css.stack}>
          {scope.locations.map((l) => (
            <Link key={l.id} href={dashboardUrl(path, { edit: '1', location: l.id, rule: rule?.id })}>
              {l.name}
            </Link>
          ))}
          {!scope.locations.length && <Link href="/dashboard">Set up a location</Link>}
        </div>
      </Card>
    )
  if (rule && rule.location_id !== site.id) notFound()
  const [issues, books, policies] = await Promise.all([
    rule
      ? [{ pattern: rule.pattern, title: rule.issue_title }]
      : issueDirectory({ ...scope, start: shiftDay(scope.end, -13), days: 14 }).then((issues) =>
          issues.filter((issue) => issue.count >= 2),
        ),
    scope.admin
      .from('playbook_library')
      .select('id,title,steps,objective,operating,basis,current_version,assigned_person_id,owner_name')
      .eq('workspace_id', scope.workspace.id)
      .eq('status', 'active')
      .not('approved_by', 'is', null)
      .eq('operating->>method', 'Create internal task')
      .or('site.is.null,site.eq.' + site.id)
      .order('title')
      .then(checked),
    scope.admin
      .from('operating_knowledge_current')
      .select('source_id')
      .eq('workspace_id', scope.workspace.id)
      .in('category', ['Policy', 'Operational guardrail'])
      .eq('status', 'Approved')
      .lte('effective', scope.end)
      .or('location_id.is.null,location_id.eq.' + site.id)
      .or('expires.is.null,expires.gte.' + scope.end)
      .limit(1)
      .then(checked),
  ])
  if (!books || !policies) throw new Error('Workflow context unavailable.')
  const eligible = books.filter(
    (b) =>
      Object.entries(b.operating).every(
        ([key, value]) =>
          ['site', 'trigger', 'requirements', 'method', 'restrictions', 'conflict'].includes(key) &&
          (value === null || typeof value === 'string'),
      ) &&
      !b.operating.conflict?.trim() &&
      (!b.basis || (b.basis.site === site.id && issues.some((i) => i.pattern === b.basis.pattern))),
  )
  const issue = issues.find((i) => i.pattern === q.pattern)
  if (q.pattern && !issue) return <Card title="Issue outside the workflow window">
    <div className={css.stack}><p>This issue needs two matching submissions at this location in the past 14 days.</p>
      <Link href={dashboardUrl(path,{location:site.id})}>Return to workflows</Link></div>
  </Card>
  const book = eligible.find((b) => b.id === q.book && (!b.basis || b.basis.pattern === issue?.pattern))
  const conditions = book
    ? [book.operating.trigger, book.operating.restrictions, book.operating.requirements].filter(Boolean)
    : []
  const perRun = Boolean(policies.length || conditions.length)
  return (
    <>
      <Link className={css.back} href={dashboardUrl(path, { location: site.id, rule: rule?.id })}>
        ← Workflows
      </Link>
      <header className={css.head}>
        <div>
          <EditorialTitle level={1} lead="Configure" accent="workflow" />
          <p>
            {site.name}
            {rule && ' · Current grant v' + rule.version}
          </p>
        </div>
      </header>
      <Card title="Issue and approved procedure">
        <div className={css.stack}>
          {issues.length && eligible.length ? (
            <form className={css.form}>
              <input type="hidden" name="edit" value="1" />
              <input type="hidden" name="location" value={site.id} />
              {rule && <input type="hidden" name="rule" value={rule.id} />}
              <label>
                Recurring issue
                <select name="pattern" defaultValue={issue?.pattern || rule?.pattern}>
                  {issues.map((i) => (
                    <option value={i.pattern} key={i.pattern}>
                      {i.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Approved playbook
                <select name="book" defaultValue={book?.id || rule?.procedure_id}>
                  {eligible.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} · v{b.current_version}
                      {b.basis?.issue ? ' · ' + b.basis.issue : ''}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <button className={styles.button}>Review workflow</button>
              </div>
            </form>
          ) : (
            <>
              {!issues.length && (
                <p>
                  At least two matching submissions in the past 14 days are required.{' '}
                  <Link href={dashboardUrl('/dashboard/themes', { location: site.id })}>
                    Inspect recurring issues
                  </Link>
                </p>
              )}
              {!eligible.length && (
                <p>
                  Approve a playbook for this location with the “Create internal task” execution method.{' '}
                  <Link href="/dashboard/playbooks">Open Business Playbooks</Link>
                </p>
              )}
            </>
          )}
        </div>
      </Card>
      {issue && q.book && !book && (
        <p role="status" className={css.notice}>
          Choose an approved playbook applicable to this issue and location.
        </p>
      )}
      {issue && book && (
        <Card title="Review authorization">
          <div className={css.stack}>
            <h3>
              {book.title} · v{book.current_version}
            </h3>
            <p>{book.objective}</p>
            <ol>
              {(book.steps as string[]).map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
            <p>
              Replova may create one task for{' '}
              {book.assigned_person_id ? book.owner_name : 'the workspace owner'} per qualifying group of
              submissions. A person completes the work. Outcome monitoring lasts 14 days.
            </p>
            {conditions.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
            {perRun && (
              <p>Current operational policies or playbook conditions require individual approval.</p>
            )}
            {rule && <p>Authorizing a new version cancels unstarted proposals from the previous grant.</p>}
            <form
              className={css.form}
              action={manageWorkflow.bind(null, site.id, rule?.id || randomUUID(), rule?.version || 0)}
            >
              <input type="hidden" name="pattern" value={issue.pattern} />
              <input type="hidden" name="book" value={book.id} />
              <input type="hidden" name="version" value={book.current_version} />
              <div className={css.pair}>
                <label>
                  Matching submissions in 14 days
                  <input
                    name="minimum"
                    type="number"
                    min="2"
                    max="20"
                    required
                    defaultValue={rule?.minimum || 3}
                  />
                </label>
                <label>
                  Approval policy
                  <select name="approval" defaultValue={perRun ? 'Each run' : rule?.approval || 'Each run'}>
                    <option value="Each run">Owner approves each run</option>
                    {!perRun && <option value="Standing grant">Standing grant for this exact task</option>}
                  </select>
                </label>
              </div>
              <input type="hidden" name="operation" value="activate" />
              <FormButton primary requireHydration>
                Authorize workflow
              </FormButton>
            </form>
          </div>
        </Card>
      )}
    </>
  )
}
