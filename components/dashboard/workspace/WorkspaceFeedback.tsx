import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { DashboardFilterLink } from '@/components/dashboard/shell/DashboardNavigation'
import Link from 'next/link'
import {
  dashboardUrl,
  dateLabel,
  feedbackPage,
  feedbackScope,
  inboxFacets,
  type InboxFacet,
  workspaceDevices,
} from '@/lib/workspaceFeedback'
import type { Query } from '@/lib/pilot/feedback'
import { Empty, ScopeBar, Select, ViewFilters, styles } from './ViewParts'
import { getPlanLimits } from '@/lib/planLimits'
import css from './FeedbackInbox.module.css'
import { CardLoading } from './CardLoading'
import { FeedbackDirectory } from './FeedbackDirectory'
import { FeedbackDetail, deviceLabel, processingLabels } from './FeedbackDetail'
import { teamDirectory } from '@/lib/workspaceTeam'
import { employeeMentionFinder } from '@/lib/employeeMentions'
import { issueDirectory } from '@/lib/recurringIssues'

const path = '/dashboard/feedback'
const maxPageSize = 500

export async function WorkspaceFeedback({ query: filters }: { query: Query }) {
  const scope = await feedbackScope(filters)
  const query = scope.q
  const size = /^\d+$/.test(query.pageSize ?? '')
    ? Math.max(1, Math.min(maxPageSize, Number(query.pageSize)))
    : 25
  const page = Math.max(0, Math.min(100000, Number.parseInt(query.page ?? '') || 0))
  const [result, facets, devices, employees, issues] = await Promise.all([
    feedbackPage(scope, page * size, size, true),
    inboxFacets(scope),
    workspaceDevices(scope),
    teamDirectory(scope),
    issueDirectory(scope),
  ])
  const { total, written, rows } = result
  const categoryOptions = (items: InboxFacet[]): [string, string][] =>
    [...new Map(items.map((f) => [f.category, f.names[0]]))].sort((a, b) => a[1].localeCompare(b[1]))
  const selected = rows.find((r) => r.id === (query.selected ?? query.entry))
  const closeHref = dashboardUrl(path, filters, { selected: undefined, entry: undefined })
  const sentimentEnabled = getPlanLimits(scope.account.plan).sentiment
  const advanced = ['issue', 'topic', 'sentiment', 'processing', 'polarity', 'employee'].some((k) => query[k])
  const mentioned = employees.find((person) => person.id === query.employee)
  const responseLabel = total === 1 ? 'response' : 'responses'
  const findMentions = employeeMentionFinder(employees)
  const linkedComment = (comment: string) => {
    const mentions = findMentions(comment)
    return mentions.length ? (
      <>
        {mentions.map(({ id, start, end }, index) => (
          <span key={start}>
            {comment.slice(mentions[index - 1]?.end ?? 0, start)}
            <Link
              prefetch={false}
              className={styles.employeeMention}
              href={dashboardUrl('/dashboard/team', { member: id }) + '#employee-profile'}
            >
              {comment.slice(start, end)}
            </Link>
          </span>
        ))}
        {comment.slice(mentions[mentions.length - 1].end)}
      </>
    ) : (
      comment
    )
  }
  return (
    <div
      className={styles.view + ' ' + css.inbox}
      data-view="feedback"
      data-detail-open={Boolean(selected)}
      data-employee-filter={mentioned ? true : undefined}
    >
      <header className={css.pageHeader}>
        <div>
          <EditorialTitle level={1} lead="Feedback" accent="inbox" />
          <p>
            {total.toLocaleString()} {responseLabel} · {written.toLocaleString()} with written comments
          </p>
        </div>
        <a
          className={styles.button}
          href={dashboardUrl('/api/dashboard/feedback/export', query, {
            page: undefined,
            selected: undefined,
          })}
        >
          Export CSV ↓
        </a>
      </header>
      <ViewFilters path={path} scope={scope} card="feedback-results">
        {query.entry && <input type="hidden" name="entry" value={query.entry} />}
        <ScopeBar scope={scope}>
          <Select
            name="source"
            label="Device"
            value={query.source}
            options={[
              ['', 'All devices'],
              ...(devices ?? []).map(
                (d) =>
                  [
                    d.id,
                    (d.device_name || d.placement || 'Feedback device') + (d.revoked_at ? ' (revoked)' : ''),
                  ] as [string, string],
              ),
            ]}
          />
          <Select
            name="rating"
            label="Rating"
            value={query.rating}
            options={[
              ['', 'All ratings'],
              ...[5, 4, 3, 2, 1].map((n) => [String(n), n + ' stars'] as [string, string]),
            ]}
          />
          <Select
            name="theme"
            label="Theme"
            value={query.theme}
            options={[['', 'All themes'], ...categoryOptions(facets)]}
          />
        </ScopeBar>
        <details className={css.advanced} open={advanced}>
          <summary>Additional filters</summary>
          <div>
            <Select
              name="processing"
              label="Processing status"
              value={query.processing}
              options={[
                ['', 'All processing states'],
                ...(Object.entries(processingLabels) as [string, string][]),
              ]}
            />
            {sentimentEnabled && (
              <Select
                name="sentiment"
                label="Sentiment"
                value={query.sentiment}
                options={[
                  ['', 'All sentiments'],
                  ['positive', 'Positive'],
                  ['neutral', 'Neutral'],
                  ['negative', 'Negative'],
                  ['mixed', 'Mixed'],
                ]}
              />
            )}
            <Select
              name="topic"
              label="Feedback topic"
              value={query.topic}
              options={[
                ['', 'All topics'],
                ...[...new Set(facets.flatMap((f) => f.names))]
                  .sort()
                  .map((name) => [name, name] as [string, string]),
              ]}
            />
            <Select
              name="issue"
              label="Recurring issue"
              value={query.issue}
              options={[
                ['', 'All recurring issues'],
                ...[...new Map(issues.filter(i=>i.count>=2).map(i=>['pattern/'+i.pattern,i.title]))].sort((a,b)=>a[1].localeCompare(b[1])),
                ...(query.issue&&!query.issue.startsWith('pattern/')?categoryOptions(facets).filter(([key])=>key===query.issue):[]),
              ]}
            />
            {employees.length > 0 && (
              <Select
                name="employee"
                label="Employee mentioned"
                value={query.employee}
                options={[
                  ['', 'All employees'],
                  ...employees.map((person) => [person.id, person.display_name] as [string, string]),
                ]}
              />
            )}
            <Select
              name="polarity"
              label="Mention type"
              value={query.polarity}
              options={[
                ['', 'All mentions'],
                ['concern', 'Concerns'],
                ['praise', 'Praise'],
              ]}
            />
          </div>
        </details>
        <div className={styles.inlineFilters + ' ' + css.controls} data-card-filter>
          {mentioned && (
            <div className={styles.employeeBadge}>
              <span>
                Mentions of <strong>{mentioned.display_name}</strong>
              </span>
              <DashboardFilterLink
                card="feedback-results"
                aria-label={'Clear employee filter for ' + mentioned.display_name}
                href={dashboardUrl(path, query, { employee: undefined, entry: undefined, page: undefined })}
              >
                ×
              </DashboardFilterLink>
            </div>
          )}
          <div className={styles.feedbackToolbarControls}>
            <div className={styles.search}>
              <input
                name="search"
                type="search"
                aria-label="Search comments or placements"
                placeholder="Search comments or placements"
                defaultValue={query.search}
              />
              <button type="submit" aria-label="Search feedback">
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <circle cx="8.5" cy="8.5" r="4.75" />
                  <path d="m12 12 4.5 4.5" />
                </svg>
              </button>
            </div>
            <div className={styles.feedbackToolbarActions}>
              <label className={styles.checkbox}>
                <input name="written" type="checkbox" value="1" defaultChecked={query.written === '1'} />{' '}
                Written only
              </label>
              <div className={styles.segments} aria-label="Review status">
                {[
                  ['', 'All responses'],
                  ['pending', 'To review'],
                  ['reviewed', 'Reviewed'],
                ].map(([value, label]) => (
                  <DashboardFilterLink
                    key={label}
                    card="feedback-results"
                    aria-current={(query.review ?? '') === value ? 'true' : undefined}
                    href={dashboardUrl(path, query, { review: value, page: undefined })}
                  >
                    {label}
                  </DashboardFilterLink>
                ))}
                {query.review && <input type="hidden" name="review" value={query.review} />}
              </div>
              <Select
                name="sort"
                label="Sort feedback"
                value={query.sort}
                options={[
                  ['newest', 'Newest first'],
                  ['oldest', 'Oldest first'],
                  ['highest', 'Highest rating'],
                  ['lowest', 'Lowest rating'],
                ]}
              />
              <div className={styles.pageSize}>
                <label>
                  Per page{' '}
                  <input
                    name="pageSize"
                    type="number"
                    min={1}
                    max={maxPageSize}
                    required
                    defaultValue={size}
                  />
                </label>
                <button className={styles.button} type="submit">
                  Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      </ViewFilters>
      <section className={styles.feedbackList} aria-label="Customer responses">
        {!!query.entry && (
          <Link className={styles.textLink} href={dashboardUrl(path, query, { entry: undefined })}>
            ← All matching feedback
          </Link>
        )}
        <FeedbackDirectory
          selected={selected?.id}
          closeHref={closeHref}
          detail={selected && <FeedbackDetail row={selected} scope={scope} issues={issues} />}
          rows={rows.map((row) => ({
            id: row.id,
            href: dashboardUrl(path, filters, { selected: row.id }),
            summary: (
              <>
                <span className={css.score} data-rating={row.rating}>
                  <span aria-hidden="true">★</span> {row.rating}
                  <small>/5</small>
                </span>
                <div className={css.preview}>
                  <strong id={'excerpt-' + row.id}>
                    {row.comment ? linkedComment(row.comment) : 'Rating only'}
                  </strong>
                  <small className={css.inlineSource}>
                    {row.location} · {deviceLabel(row)}
                  </small>
                  <div className={css.labels}>
                    {row.urgent && <b data-tone="urgent">Needs attention</b>}
                    {sentimentEnabled && row.sentiment && <b data-tone={row.sentiment}>{row.sentiment}</b>}
                    {[...new Set(row.themes.map((t) => t.name))].slice(0, 2).map((name) => (
                      <span key={name}>{name}</span>
                    ))}
                    {row.analysis_status !== 'ready' && (
                      <b data-tone={row.analysis_status}>{processingLabels[row.analysis_status]}</b>
                    )}
                  </div>
                </div>
                <div className={css.sourceColumn}>
                  <span>{row.location}</span>
                  <small>{deviceLabel(row)}</small>
                </div>
                <div className={css.received}>
                  <time dateTime={row.created_at}>
                    {row.original_review_date ?? dateLabel(row.created_at, row.zone)}
                  </time>
                  <small>
                    {row.source === 'yelp'
                      ? 'Time unknown'
                      : new Intl.DateTimeFormat('en-US', { timeStyle: 'short', timeZone: row.zone }).format(
                          new Date(row.created_at),
                        )}
                  </small>
                  <small className={css.inlineReview}>{row.reviewed_at ? 'Reviewed' : 'To review'}</small>
                </div>
                <div className={css.statusColumn}>
                  <span>{row.reviewed_at ? 'Reviewed' : 'To review'}</span>
                  <small>{row.comment ? processingLabels[row.analysis_status] : 'Rating only'}</small>
                </div>
              </>
            ),
          }))}
          footer={
            <>
              {!rows.length && (
                <Empty>
                  {total
                    ? 'No responses on this page.'
                    : mentioned
                      ? 'No private feedback mentions ' + mentioned.display_name + ' in this view.'
                      : 'No customer responses match these filters.'}
                </Empty>
              )}
              <footer className={styles.pager}>
                <span>
                  {rows.length && total > 1
                    ? `${page * size + 1}–${page * size + rows.length} of ${total} responses`
                    : `${total} ${responseLabel}`}
                </span>
                <div>
                  {page > 0 && (
                    <DashboardFilterLink
                      card="feedback-results"
                      className={styles.button}
                      aria-label="Previous page"
                      href={dashboardUrl(path, query, { page: String(page - 1) })}
                    >
                      ‹
                    </DashboardFilterLink>
                  )}
                  {(page + 1) * size < total && (
                    <DashboardFilterLink
                      card="feedback-results"
                      className={styles.button}
                      aria-label="Next page"
                      href={dashboardUrl(path, query, { page: String(page + 1) })}
                    >
                      ›
                    </DashboardFilterLink>
                  )}
                </div>
              </footer>
            </>
          }
        />
        <CardLoading id="feedback-results" label="feedback results" />
      </section>
    </div>
  )
}
