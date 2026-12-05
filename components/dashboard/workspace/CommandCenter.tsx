import Link from 'next/link'
import { redirect } from 'next/navigation'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { CitationButton } from '@/components/dashboard/evidence/CitationButton'
import { commandFilters, type Activity, type Operations } from '@/lib/commandCenter'
import { ratingTotals } from '@/lib/workspaceRatings'
import { dashboardIdentity } from '@/lib/dashboardOwnership'
import { checked, pilotContext } from '@/lib/pilot/access'
import type { Query } from '@/lib/pilot/feedback'
import { frequency } from '@/lib/recurringIssues'
import {
  dashboardUrl,
  dateLabel,
  shiftDay,
  workspaceScope,
  workspaceSummary,
  type Summary,
  type WorkspaceScope,
} from '@/lib/workspaceFeedback'
import { chartPeriods, dayColumns } from './Charts'
import { CollapsibleChart, TrendChart } from './TrendChart'
import { DashboardFilters } from './DashboardFilters'
import { Card, Empty, EvidenceLink, ScopeBar, styles } from './ViewParts'
import css from './CommandCenter.module.css'

const fmt = (n: number) => n.toLocaleString('en-US')
const span = (a: string, b: string) => dateLabel(a) + ' – ' + dateLabel(b) + ', ' + b.slice(0, 4)
const actionUrl = (id: string, site: string) =>
  dashboardUrl('/dashboard/corrective-actions', { id, location: site })

function Experience({ scope, summary }: { scope: WorkspaceScope; summary: Summary }) {
  const current = summary.days.filter((d) => d.day >= scope.start)
  const stats = ratingTotals(current),
    prior = ratingTotals(summary.days.filter((d) => d.day < scope.start))
  const compare = scope.q.range !== 'all'
  const chart = scope.days > 30 ? chartPeriods(scope.start, scope.days) : null
  if (chart)
    for (const d of current) {
      const col = chart.columns[chart.index(d.day)]
      if (col) {
        col.values[0] += d.high
        col.values[1] += d.mid
        col.values[2] += d.low
      }
    }
  const columns = chart?.columns ?? dayColumns(scope.start, scope.days, current)
  const cards = [
    {
      label: 'Average rating',
      value: stats.average?.toFixed(1) ?? '—',
      unit: '/ 5',
      before: prior.average?.toFixed(1),
    },
    { label: 'Submissions', value: fmt(stats.count), before: fmt(prior.count) },
    {
      label: 'Rated 4–5 stars',
      value: stats.highShare === null ? '—' : Math.round(stats.highShare) + '%',
      before: prior.highShare === null ? undefined : Math.round(prior.highShare) + '%',
    },
  ]
  return (
    <>
      <dl className={css.metrics} aria-label="Customer experience">
        {cards.map((k) => (
          <div key={k.label}>
            <dt>{k.label}</dt>
            <dd>
              {k.value} <small>{k.unit}</small>
            </dd>
            {compare && <dd className={css.prior}>{k.before ? k.before + ' prior' : 'No prior ratings'}</dd>}
          </div>
        ))}
      </dl>
    <Card title="Satisfaction trend" description={span(scope.start, scope.end)}>
      {stats.count ? (
        <CollapsibleChart
          inline
          title="Ratings over time"
          description={chart ? 'Submissions per ' + chart.interval + '-day interval' : 'Submissions per day'}
        >
          <TrendChart
            columns={columns}
            label="Rating distribution over time"
            series={['4–5 stars', '3 stars', '1–2 stars'].map((name, i) => ({
              id: name,
              name,
              color: ['#34475b', '#708599', '#a3aeb9'][i],
              values: columns.map((col) => col.values[i]),
            }))}
          />
        </CollapsibleChart>
      ) : (
        <Empty>
          No customer feedback in this period. Choose another range or collect a response with a Tap.
        </Empty>
      )}
      {stats.count > 0 && compare && Math.min(stats.count, prior.count) < 20 && (
        <p className={css.note}>
          Limited comparison sample. At least one period has fewer than 20 submissions.
        </p>
      )}
      <div className={css.foot}>
        <CitationButton
          citation={{
            type: 'metric',
            id: 'ratings',
            location: scope.location?.id || 'all',
            start: scope.start,
            end: scope.end,
          }}
        >
          Inspect rating calculation
        </CitationButton>
        <EvidenceLink scope={scope} query={{}}>
          Feedback inbox
        </EvidenceLink>
      </div>
    </Card>
    </>
  )
}

function Topics({ scope, summary }: { scope: WorkspaceScope; summary: Summary }) {
  const topics = summary.topics.filter((t) => t.praise || t.concern).slice(0, 5)
  const max = Math.max(1, ...topics.map((t) => t.praise + t.concern))
  return (
    <Card title="Feedback by topic" description="Distinct submissions mentioning each category">
      {topics.length ? (
        <>
          <div className={css.key}>
            <span>Praise</span>
            <span>Concern</span>
          </div>
          <ul className={css.topics}>
            {topics.map((t) => (
              <li key={t.key}>
                <div>
                  <EvidenceLink scope={scope} query={{ theme: t.key }}>
                    {t.name}
                  </EvidenceLink>
                  <span>
                    {fmt(t.praise)} / {fmt(t.concern)}
                  </span>
                </div>
                <div className={css.bar} aria-hidden="true">
                  <i style={{ width: (100 * t.praise) / max + '%' }} />
                  <i style={{ width: (100 * t.concern) / max + '%' }} />
                </div>
              </li>
            ))}
          </ul>
          <p className={css.note}>
            One response can mention several topics. Each topic counts once per response.
          </p>
        </>
      ) : (
        <Empty>Topics appear when written feedback has been analyzed.</Empty>
      )}
    </Card>
  )
}

export async function CommandCenter({ query }: { query: Query }) {
  const owner = await pilotContext()
  const key = 'replova_command_' + owner.workspace.id
  const { jar } = await dashboardIdentity()
  const restored = commandFilters(
    query,
    jar.get(key)?.value,
    owner.locations.filter((l) => l.workspace_id === owner.workspace.id).map((l) => l.id),
  )
  if (Object.keys(restored).length > Object.keys(query).length) redirect(dashboardUrl('/dashboard', restored))
  const scope = await workspaceScope(restored, owner)
  const [ratings, work] = await Promise.allSettled([
    workspaceSummary(scope),
    (async () =>
      checked(
        await scope.admin.rpc('command_center_operations', {
          p_workspace: scope.workspace.id,
          p_actor: scope.account.auth_user_id,
          p_location: scope.location?.id ?? null,
          p_start: scope.q.range === 'all' ? null : scope.start,
          p_end: scope.end,
        }),
      ) as Operations)(),
  ])
  const summary = ratings.status === 'fulfilled' ? ratings.value : null
  const ops = work.status === 'fulfilled' ? work.value : null
  const range = {
    location: scope.location?.id || 'all',
    start: scope.start,
    end: scope.end,
    range: scope.q.range,
  }
  const siteName = (site: string) => scope.locations.find((l) => l.id === site)?.name
  const issueUrl = (p: Operations['patterns'][number]) =>
    dashboardUrl('/dashboard/themes', { ...range, location: p.site, pattern: p.pattern })
  const issue = ops?.patterns.find((p) => p.stage !== 'Resolved')
  const workDone = ops?.activity.find(
    (a) =>
      a.label === 'Workflows verified' ||
      a.label === 'Provider steps executed' ||
      a.label === 'Actions completed',
  )
  const current = ratingTotals(summary?.days.filter((d) => d.day >= scope.start) || [])
  const prior = ratingTotals(summary?.days.filter((d) => d.day < scope.start) || [])
  const change = frequency(
    {
      count: current.high,
      prior: prior.high,
      total: current.count,
      priorTotal: prior.count,
      incomplete: false,
    },
    scope.q.range !== 'all',
  )
  const top = summary?.topics.toSorted((a, b) => b.concern - a.concern).find((t) => t.concern)
  const action = (item: Activity) => (
    <CitationButton
      citation={{
        type: item.kind,
        id: item.id,
        version: item.revision ?? undefined,
        location: item.site || undefined,
      }}
    >
      {item.title}
    </CitationButton>
  )
  return (
    <div className={styles.view + ' ' + css.center} data-view="overview" data-command-center>
      <header className={css.heading}>
        <EditorialTitle level={1} lead="Command" accent="center" />
      </header>
      <DashboardFilters path="/dashboard" preferenceKey={key} key={JSON.stringify(scope.q)}>
        {scope.q.product && <input type="hidden" name="product" value={scope.q.product} />}
        <ScopeBar scope={scope} comparison="prior" />
      </DashboardFilters>
      {(!summary || !ops) && (
        <aside role="alert" className={css.warning}>
          {!summary ? 'Feedback analytics' : 'Operational records'} could not be loaded.
          {!ops && !summary ? ' Operational records are also unavailable.' : ''}{' '}
          <a href={dashboardUrl('/dashboard', scope.query)}>Retry dashboard</a>
        </aside>
      )}
      <section className={css.brief}>
        <h2>Operational briefing</h2>
        <div>
          <p>
            {issue ? (
              <>
                <Link href={issueUrl(issue)}>{issue.title}</Link> appeared in {fmt(issue.reports)} submissions
                at {siteName(issue.site)}.
              </>
            ) : top ? (
              <>
                <EvidenceLink scope={scope} query={{ theme: top.key, polarity: 'concern' }}>
                  {top.name}
                </EvidenceLink>{' '}
                drew {fmt(top.concern)} concern {top.concern === 1 ? 'report' : 'reports'}.
              </>
            ) : current.count ? (
              <>
                Customers submitted{' '}
                <EvidenceLink scope={scope} query={{}}>
                  {fmt(current.count)} responses
                </EvidenceLink>{' '}
                in this period.
              </>
            ) : !summary ? (
              'Feedback totals are unavailable.'
            ) : (
              'No customer feedback in the selected period.'
            )}
          </p>
          {ops && ops.queueCount > 0 && (
            <p>
              <a href="#operational-priorities">
                {fmt(ops.queueCount)} corrective {ops.queueCount === 1 ? 'action needs' : 'actions need'}{' '}
                attention
              </a>{' '}
              at period end{ops.approvals ? ' · ' + fmt(ops.approvals) + ' awaiting approval' : ''}.
            </p>
          )}
          {['Rising', 'Falling'].includes(change) && (
            <p>
              Four- and five-star ratings {change === 'Rising' ? 'rose' : 'fell'} from{' '}
              <EvidenceLink
                scope={scope}
                query={{
                  range: 'custom',
                  start: shiftDay(scope.start, -scope.days),
                  end: shiftDay(scope.start, -1),
                }}
              >
                {Math.round(prior.highShare!)}%
              </EvidenceLink>{' '}
              to{' '}
              <EvidenceLink scope={scope} query={{}}>
                {Math.round(current.highShare!)}%
              </EvidenceLink>
              .
            </p>
          )}
          {workDone && (
            <p>
              {workDone.label} · <a href="#operational-activity">{fmt(workDone.n)} in this period</a>.
            </p>
          )}
        </div>
      </section>
      {!scope.locations.length && (
        <Link className={styles.button} href="/dashboard/devices?setup=open">
          Create a location and set up a device
        </Link>
      )}
      <div className={css.grid}>
        <div className={css.performance}>
          {summary && <Experience scope={scope} summary={summary} />}
          {summary && <Topics scope={scope} summary={summary} />}
        </div>
        <div className={css.operations}>
        {ops && (
          <section id="operational-priorities" className={styles.card}>
            <header className={styles.cardHeader}>
              <div>
                <h2>Operational priorities</h2>
                <p>
                  Through {dateLabel(scope.end)} · {fmt(ops.queueCount)} corrective{' '}
                  {ops.queueCount === 1 ? 'action' : 'actions'} needing attention
                </p>
              </div>
            </header>
            {ops.queue.map((item) => (
              <div className={css.row} key={item.id}>
                <small>
                  {item.label} · {siteName(item.site)}
                </small>
                <Link href={actionUrl(item.id, item.site)}>
                  {item.title} <span aria-hidden="true">→</span>
                </Link>
              </div>
            ))}
            {!ops.queueCount && (
              <Empty>No approvals, blocked actions or overdue corrective tasks at period end.</Empty>
            )}
            {ops.queueCount > ops.queue.length && (
              <Link href={dashboardUrl('/dashboard/corrective-actions', { location: range.location })}>
                View corrective actions →
              </Link>
            )}
            {ops.patterns
              .filter((p) => p.stage !== 'Resolved')
              .slice(0, 3)
              .map((p) => (
                <div className={css.row} key={p.site + p.pattern}>
                  <small>
                    {fmt(p.reports)} reporting submissions · {siteName(p.site)}
                  </small>
                  <Link href={issueUrl(p)}>
                    {p.title} <span aria-hidden="true">→</span>
                  </Link>
                </div>
              ))}
            {issue?.hasGuidance === false && (
              <div className={css.row}>
                <small>Missing business context · {siteName(issue.site)}</small>
                <Link href={dashboardUrl('/dashboard/knowledge', { location: issue.site })}>
                  Review available business guidance →
                </Link>
                <span>No current approved Business Knowledge source covers this location.</span>
              </div>
            )}
            {summary?.urgent.map((item) => (
              <div key={item.id} className={css.row}>
                <small>Flagged feedback · {dateLabel(item.day)}</small>
                <EvidenceLink scope={scope} query={{ entry: item.id }}>
                  Inspect urgent submission
                </EvidenceLink>
              </div>
            ))}
            {ops.activity
              .filter((a) => a.label === 'Provider exceptions' || a.label === 'Investigations failed')
              .map((a) => (
                <div className={css.row} key={a.label}>
                  <small>{a.label} · Latest in period</small>
                  {action(a)}
                </div>
              ))}
            <Link href={dashboardUrl('/dashboard/playbooks', { ...range, view: 'plans', status: 'Active' })}>
              View active playbooks →
            </Link>
          </section>
        )}
        {ops && (
          <section id="operational-activity" className={styles.card}>
            <header className={styles.cardHeader}>
              <div>
                <h2>AI and workflow activity</h2>
                <p>Recorded events in the selected period</p>
              </div>
            </header>
            {ops.activity.length ? (
              <ul className={css.activity}>
                {ops.activity.map((a) => (
                  <li key={a.label}>
                    <b>{fmt(a.n)}</b>
                    <div>
                      <strong>{a.label}</strong>
                      <div>Latest · {action(a)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>
                No investigations, corrective action transitions or provider results recorded in this period.
              </Empty>
            )}
          </section>
        )}
        </div>
        {ops && (
          <section className={styles.card + ' ' + css.impact}>
            <header className={styles.cardHeader}>
              <div>
                <h2>Corrective action outcomes</h2>
                <p>Reviewed changes in complaint frequency at the affected location</p>
              </div>
            </header>
            {ops.impacts.length ? (
              ops.impacts.map((i) => (
                <article className={css.outcome} key={i.id}>
                  <div>
                    <small>{siteName(i.site)}</small>
                    <h3>
                      <Link href={actionUrl(i.id, i.site)}>{i.title} →</Link>
                    </h3>
                  </div>
                  {[
                    { label: 'Before execution', sample: i.baseline },
                    { label: 'After completion', sample: i.outcome },
                  ].map(({ label, sample: s }) => {
                    return (
                      <div key={label}>
                        <small>{label}</small>
                        <strong>
                          {s.total ? ((100 * s.matches) / s.total).toFixed(1) + '%' : 'No feedback'}
                        </strong>
                        <span>
                          {s.matches} of {s.total} submissions · {span(s.start, s.end)}
                        </span>
                      </div>
                    )
                  })}
                  <p>
                    {Math.min(i.baseline.total, i.outcome.total) < 20 && 'Limited sample. '}
                    {(i.baseline.pending > 0 || i.outcome.pending > 0) && 'Analysis is incomplete. '}
                    Seasonality and other operational changes can affect this comparison.
                  </p>
                </article>
              ))
            ) : (
              <Empty>
                No outcome reviews in this period. A completed monitoring review adds its before-and-after
                measurements here.
              </Empty>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
