import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { DirectorySection, DirectoryViews } from '@/components/dashboard/workspace/WorkspaceDirectory'
import { styles } from '@/components/dashboard/workspace/ViewParts'
import { checked } from '@/lib/pilot/access'
import { isUuid } from '@/lib/playbook'
import type { Query } from '@/lib/pilot/feedback'
import { dashboardUrl, workspaceScope } from '@/lib/workspaceFeedback'
import css from '../corrective-actions/Actions.module.css'
import { WorkflowEditor } from './WorkflowEditor'
import { Execution, RuleDetail } from './WorkflowDetail'

export const metadata = { title: 'Workflows' }
export default async function Workflows({ searchParams }: { searchParams: Promise<Query> }) {
  const q = await searchParams
  const scope = await workspaceScope({ location: q.location || (q.run || q.rule ? 'all' : undefined) })
  const href = (query: Query) =>
    dashboardUrl('/dashboard/workflows', { location: scope.location?.id || 'all', ...query })
  const notice = q.notice && (
    <p className={css.notice} role="status">
      {q.notice}
    </p>
  )
  if (q.run)
    return (
      <div className={styles.view}>
        <Execution scope={scope} id={q.run} />
      </div>
    )
  if (q.rule && !isUuid(q.rule)) notFound()
  const rule =
    q.rule && scope.ids.length
      ? checked(
          await scope.admin
            .from('workflow_directory')
            .select('*')
            .in('location_id', scope.ids)
            .eq('id', q.rule)
            .maybeSingle(),
        )
      : null
  if (q.rule && !rule) notFound()
  if (q.edit === '1')
    return (
      <div className={styles.view}>
        {notice}
        <WorkflowEditor scope={scope} rule={rule} q={q} />
      </div>
    )
  if (rule)
    return (
      <div className={styles.view}>
        {notice}
        <RuleDetail scope={scope} rule={rule} />
      </div>
    )
  const page = Math.max(1, Math.min(100000, parseInt(q.page || '') || 1))
  const search = q.search?.trim().slice(0, 120)
  let read = scope.admin
    .from('workflow_directory')
    .select('*', { count: 'exact' })
    .in('location_id', scope.ids)
  if (search) read = read.ilike('title', '%' + search.replace(/[\\%_]/g, '\\$&') + '%')
  const res = scope.ids.length
    ? await read.order('issue_title')
        .order('id')
        .range((page - 1) * 25, page * 25 - 1)
    : { data: [], error: null, count: 0 }
  const rows = checked(res)
  return (
    <div className={styles.view}>
      {notice}
      <header className={css.head}>
        <div>
          <EditorialTitle level={1} lead="Operational" accent="workflows" />
          <p>Turn recurring feedback into approved work at each location.</p>
        </div>
        {scope.locations.length > 0 && (
          <Link className={styles.button + ' ' + styles.primary} href={href({ edit: '1' })}>
            Configure workflow
          </Link>
        )}
      </header>
      <DirectoryViews label="Workflow views" views={[
        { href: href({}), label: 'Feedback workflows', current: true },
        { href: dashboardUrl('/dashboard/playbooks', { legacy:'1', location:scope.location?.id }), label: 'Provider history' },
      ]} />
      <DirectorySection
        title="Feedback workflows"
        tools={
          <form className={css.filters}>
            <label>
              Search workflows
              <input type="search" name="search" defaultValue={search} />
            </label>
            <label>
              Location
              <select name="location" defaultValue={scope.location?.id || 'all'}>
                <option value="all">All locations</option>
                {scope.locations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <button className={styles.button}>Apply</button>
          </form>
        }
      >
        <div className={css.scroll}>
          {rows?.length ? (
            <table className={css.table}>
              <thead>
                <tr>
                  {['Workflow and playbook', 'Trigger', 'Authorization', 'Status', 'Latest execution'].map(
                    (h) => (
                      <th key={h}>{h}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const site = scope.locations.find((s) => s.id === r.location_id)!
                  return (
                    <tr key={r.id}>
                      <td>
                        <Link href={href({ location: site.id, rule: r.id })}>{r.title}</Link>
                        <small>
                          {site.name} · Playbook v{r.procedure_version}
                        </small>
                      </td>
                      <td>
                        {r.issue_title}
                        <small>{r.minimum} submissions in 14 days</small>
                      </td>
                      <td>{r.approval}</td>
                      <td>
                        {!r.enabled ? 'Paused' : !r.due_at ? 'Blocked' : 'Active'}
                        {r.result !== r.last_stage && <small>{r.result}</small>}
                      </td>
                      <td>
                        {r.last_run ? (
                          <Link href={href({ location: site.id, run: r.last_run })}>
                            {r.last_stage}
                            <small>
                              {new Date(r.last_run_at).toLocaleDateString('en-US', {
                                timeZone: site.pilot_timezone,
                              })}
                            </small>
                          </Link>
                        ) : (
                          'No runs yet'
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : (
            <div className={css.stack}>
              <h3>{search ? 'No matching workflows' : page > 1 ? 'No workflows on this page' : 'No configured workflows'}</h3>
              <p>
                Choose a recurring issue and an approved internal-task playbook to set a feedback threshold
                and approval policy.
              </p>
              {!scope.locations.length && <Link href="/dashboard">Set up a location</Link>}
            </div>
          )}
        </div>
      </DirectorySection>
      <div className={css.footer}>
        {page > 1 && <Link href={href({ search, page: String(page - 1) })}>Previous page </Link>}
        {page * 25 < (res.count || 0) && <Link href={href({ search, page: String(page + 1) })}>Next page </Link>}
      </div>
    </div>
  )
}
