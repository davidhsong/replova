import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { dashboardUrl, dateLabel, feedbackScope, workspaceSummary, type WorkspaceScope } from '@/lib/workspaceFeedback'
import { categoryLabel, frequency, issueDirectory, issueStatus, type Issue } from '@/lib/recurringIssues'
import type { Query } from '@/lib/pilot/feedback'
import { ScopeBar, ViewFilters, Select, styles } from './ViewParts'
import { IssueDetails } from './IssueDetails'
import css from './RecurringIssues.module.css'

const path = '/dashboard/themes'
function FrequencyBars({ issue, scope }: { issue: Issue; scope: WorkspaceScope }) {
  const buckets = Array.from({ length: 10 }, () => ({ count: 0, total: 0 }))
  const slot = (day: string) =>
    Math.floor((((Date.parse(day) - Date.parse(scope.start)) / 86400000) * 10) / scope.days)
  for (const d of issue.volume) {
    const bucket = buckets[slot(d.day)]
    if (bucket) bucket.total += d.n
  }
  for (const d of issue.days) {
    const bucket = buckets[slot(d.day)]
    if (bucket) bucket.count += d.n
  }
  const rates = buckets.map((b) => (b.total ? b.count / b.total : 0)),
    peak = Math.max(...rates, 0.001)
  return (
    <span className={css.spark} aria-hidden="true">
      {rates.map((r, index) => (
        <i key={index} style={{ height: (r / peak) * 100 + '%' }} />
      ))}
    </span>
  )
}
export function priority(issue: Issue, scope: WorkspaceScope) {
  if (issue.urgent) return 'Urgent feedback'
  return frequency(issue, scope.q.range !== 'all') === 'Rising' ? 'Rising frequency' : 'Standard'
}
export async function RecurringIssues({ query }: { query: Query }) {
  const scope = await feedbackScope({
    ...query,
    range: query.range ?? (query.start || query.end ? 'custom' : '30'),
  })
  const issues = await issueDirectory(scope)
  if (query.pattern) {
    const issue = issues.find((i) => i.pattern === query.pattern && i.location === query.location)
    if (!issue) notFound()
    return <IssueDetails scope={scope} issue={issue} />
  }
  const summary = await workspaceSummary(scope)
  const topics = summary.topics.filter(topic => topic.concern).toSorted((a,b) => b.concern - a.concern)
  const topConcern = Math.max(1, ...topics.map(topic => topic.concern))
  const sites = new Map(scope.locations.map((l) => [l.id, l.name]))
  const options = (values: string[]): [string, string][] => [...new Set(values)].sort().map((s) => [s, s])
  const rows = issues.filter(
    (i) =>
      (!query.search ||
        [i.title, categoryLabel(i.category), sites.get(i.location)]
          .join(' ')
          .toLowerCase()
          .includes(query.search.toLowerCase())) &&
      (!query.category || query.category === i.category) &&
      (!query.across || query.across === i.pattern) &&
      (!query.stage || query.stage === issueStatus(i)) &&
      (!query.priority || query.priority === priority(i, scope)),
  )
  rows.sort((a, b) => {
    if (query.sort === 'name') return a.title.localeCompare(b.title)
    if (query.sort === 'recent') return b.last.localeCompare(a.last) || b.count - a.count
    if (query.sort !== 'volume') {
      const rank = (i: Issue) => (i.urgent ? 2 : priority(i, scope) === 'Rising frequency' ? 1 : 0)
      const delta = rank(b) - rank(a)
      if (delta) return delta
    }
    return b.count - a.count || a.title.localeCompare(b.title) || a.location.localeCompare(b.location)
  })
  const pages = Math.max(1, Math.ceil(rows.length / 30)),
    page = Math.min(pages, Math.max(1, Number.parseInt(query.page ?? '1') || 1))
  return (
    <div className={styles.view + ' ' + css.workspace} data-view="themes">
      <header className={css.head}>
        <div>
          <EditorialTitle level={1} lead="Recurring" accent="issues" />
          <p>
            {issues.length} {issues.length === 1 ? 'issue' : 'issues'} · A pattern requires two or more
            submissions reporting the same experience at one location.
          </p>
        </div>
        <Link className={styles.button} href={dashboardUrl(path, scope.query, { view: 'themes' })}>
          Browse feedback themes
        </Link>
      </header>
      <ViewFilters scope={scope} path={path}>
        <ScopeBar scope={scope} />
        {query.across && (
          <>
            <input type="hidden" name="across" value={query.across} />
            <Link href={dashboardUrl(path, query, { across: undefined })}>Show all patterns</Link>
          </>
        )}
        <div className={css.tools}>
          <label className={css.search}>
            <span className={styles.srOnly}>Search issues</span>
            <input
              name="search"
              type="search"
              placeholder="Search issues or locations"
              defaultValue={query.search}
            />
          </label>
          <Select
            name="category"
            label="Category"
            value={query.category}
            options={[
              ['', 'All categories'],
              ...[...new Set(issues.map((i) => i.category))]
                .sort()
                .map((c): [string, string] => [c, categoryLabel(c)]),
            ]}
          />
          <Select
            name="stage"
            label="Issue status"
            value={query.stage}
            options={[['', 'All statuses'], ...options(issues.map(issueStatus))]}
          />
          <Select
            name="priority"
            label="Priority"
            value={query.priority}
            options={[['', 'All priorities'], ...options(issues.map((i) => priority(i, scope)))]}
          />
          <Select
            name="sort"
            label="Sort issues"
            value={query.sort}
            options={[
              ['', 'Priority first'],
              ['volume', 'Most submissions'],
              ['recent', 'Most recent'],
              ['name', 'Issue name'],
            ]}
          />
          <button className={styles.button}>Apply</button>
        </div>
      </ViewFilters>
      <div className={css.insightLayout}>
      <section className={css.categorySummary} aria-label="Operational categories">
        <h2>Operational categories</h2>
        <p>Concern reports by topic</p>
        {topics.length ? (
          <ul>
            {topics.slice(0, 8).map(topic => (
              <li key={topic.key}>
                <Link href={dashboardUrl('/dashboard/feedback', scope.query, { theme: topic.key, polarity:'concern' })}>
                  <span>{topic.name}</span><strong>{topic.concern}</strong>
                </Link>
                <div aria-hidden="true"><i style={{ width: (topic.concern / topConcern) * 100 + '%' }} /></div>
              </li>
            ))}
          </ul>
        ) : <p>No analyzed concerns in this period.</p>}
        <p>Category totals include historical demo feedback where available. A recurring pattern requires two distinct first-party submissions about the same experience at one location.</p>
      </section>
      <section className={css.paper} aria-label="Issue directory">
        <div className={css.sectionHead}>
          <h2>Issue directory</h2>
          <span>
            {rows.length} {rows.length === 1 ? 'result' : 'results'}
          </span>
        </div>
        <div className={css.tableWrap}>
          <table className={css.table}>
            <thead>
              <tr>
                <th>Issue and category</th>
                <th>Location</th>
                <th>Submissions</th>
                <th>Frequency trend</th>
                <th>First / latest</th>
                <th>Status and priority</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice((page - 1) * 30, page * 30).map((i) => (
                <tr key={i.location + i.pattern}>
                  <th scope="row">
                    <Link
                      href={dashboardUrl(path, query, {
                        location: i.location,
                        pattern: i.pattern,
                        from: scope.q.location ?? scope.location?.id ?? 'all',
                        range: scope.q.range,
                      })}
                    >
                      {i.title}
                    </Link>
                    <small>{categoryLabel(i.category)}</small>
                  </th>
                  <td>
                    {sites.get(i.location)}
                    {!query.across &&
                      issues.some((p) => p.pattern === i.pattern && p.location !== i.location) && (
                        <small>
                          <Link
                            href={dashboardUrl(path, scope.query, { location: 'all', across: i.pattern })}
                          >
                            Across locations
                          </Link>
                        </small>
                      )}
                  </td>
                  <td>
                    <strong>{i.count}</strong>
                    <small>of {i.total} responses</small>
                  </td>
                  <td>
                    <FrequencyBars issue={i} scope={scope} />
                    {frequency(i, scope.q.range !== 'all')}
                  </td>
                  <td>
                    {i.first ? dateLabel(i.first) : '—'}
                    <small>{i.last ? dateLabel(i.last) : '—'}</small>
                  </td>
                  <td>
                    {issueStatus(i)}
                    <small className={i.urgent ? css.urgent : undefined}>{priority(i, scope)}</small>
                    {i.events[0]?.plan_id && <small>Playbook linked</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <div className={css.empty}>
            <h3>{issues.length ? 'No matching issues' : 'No recurring issues in this period'}</h3>
            <p>
              {issues.length
                ? 'Change the search or filters to see more issues.'
                : 'Isolated concerns and unclassified comments are available in the feedback inbox.'}
            </p>
            <Link href={dashboardUrl('/dashboard/feedback', scope.query)}>Open feedback inbox →</Link>
          </div>
        )}
        {pages > 1 && (
          <nav className={css.pager} aria-label="Directory pages">
            {page > 1 && <Link href={dashboardUrl(path, query, { page: String(page - 1) })}>Previous</Link>}{' '}
            Page {page} of {pages}{' '}
            {page < pages && <Link href={dashboardUrl(path, query, { page: String(page + 1) })}>Next</Link>}
          </nav>
        )}
      </section>
      </div>
    </div>
  )
}
