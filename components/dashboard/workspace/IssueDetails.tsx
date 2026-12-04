import { authorizeTurns } from '@/lib/evidenceInspection'
import type { AssistantTurn } from '@/lib/assistantTypes'
import { sourceCitation } from '@/lib/citations'
import { CitationButton } from '@/components/dashboard/evidence/CitationButton'
import Link from 'next/link'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { getPlanLimits } from '@/lib/planLimits'
import { knowledgeMatches } from '@/lib/businessKnowledge'
import { checked } from '@/lib/pilot/access'
import { issueStatus, categoryLabel, frequency, observations, type Issue } from '@/lib/recurringIssues'
import { dashboardUrl, dateLabel, percent, share, type WorkspaceScope } from '@/lib/workspaceFeedback'
import { changeIssue } from '@/app/dashboard/themes/actions'
import { InvestigateIssue } from './InvestigateIssue'
import { chartPeriods } from './Charts'
import { FormButton } from './FormButton'
import { styles } from './ViewParts'
import css from './RecurringIssues.module.css'
import { OperationalAnswer } from '@/app/dashboard/assistant/OperationalAnswer'

export async function IssueDetails({ scope, issue }: { scope: WorkspaceScope; issue: Issue }) {
  const path = '/dashboard/themes',
    status = issueStatus(issue),
    query = {
      ...scope.q,
      ...scope.query,
      location: issue.location,
      pattern: issue.pattern,
      notice: undefined,
    }
  const page = Math.min(
    Math.max(1, Math.ceil(issue.count / 10)),
    Math.max(1, parseInt(scope.q.evidencePage ?? '1') || 1),
  )
  const latest = issue.events[0],
    planId = issue.events.find((e) => e.plan_id)?.plan_id
  const chosen = issue.events.find((e) => String(e.id) === scope.q.snapshot)
  const snapshotPage = Math.min(100000, Math.max(1, parseInt(scope.q.sourcesPage ?? '1') || 1))
  const [rows, context, plan, followup, saved, savedReport] = await Promise.all([
    observations(scope, issue.pattern, (page - 1) * 10, 10),
    knowledgeMatches(scope, issue.location, issue.title + ' ' + categoryLabel(issue.category)),
    planId
      ? scope.admin
          .from('issue_playbooks')
          .select('id,theme,dashboard_plan,archived_at')
          .eq('id', planId)
          .eq('location_id', issue.location)
          .maybeSingle()
          .then(checked)
      : null,
    latest && ['Monitoring', 'Resolved'].includes(status)
      ? scope.admin
          .rpc('recurring_followup', {
            p_location: issue.location,
            p_pattern: issue.pattern,
            p_event: latest.id,
          })
          .then(checked)
      : null,
    chosen
      ? scope.admin
          .rpc('recurring_saved_evidence', {
            p_location: issue.location,
            p_pattern: issue.pattern,
            p_event: chosen.id,
          })
          .order('at', { ascending: false })
          .order('id')
          .range((snapshotPage - 1) * 10, snapshotPage * 10)
          .then(checked)
      : null,
    issue.investigations[0] && getPlanLimits(scope.account.plan).sentiment
      ? scope.admin
          .from('assistant_turns')
          .select('id,question,status,answer,evidence,follow_ups,message,created_at')
          .eq('conversation_id', issue.investigations[0].id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
          .then(checked)
      : null,
  ])
  const report=savedReport ? (await authorizeTurns(scope,[savedReport as AssistantTurn]))[0] : null
  const [first, ...rest] = issue.title.split(' ')
  const { columns, index } = chartPeriods(scope.start, scope.days)
  const points = columns.map((c) => ({ ...c, matches: 0, total: 0 }))
  for (const d of issue.days) points[index(d.day)].matches += d.n
  for (const d of issue.volume) {
    const i = index(d.day)
    if (points[i]) points[i].total += d.n
  }
  const rate = (k: number, n: number) => (n ? percent(share(k, n)) : '—')
  const max = Math.ceil(Math.max(1, ...points.map((b) => (b.total ? (100 * b.matches) / b.total : 0))))
  const back = dashboardUrl(path, scope.q, {
    pattern: undefined,
    location: scope.q.from || issue.location,
    from: undefined,
    evidencePage: undefined,
    notice: undefined,
    theme: undefined,
    polarity: undefined,
  })
  const eventForm = (stage: string) => changeIssue.bind(null, query, latest?.id ?? 0, stage)
  const evidenceLink = (id: string, historical = false) =>
    dashboardUrl('/dashboard/feedback', historical ? {} : scope.query, { location: issue.location, entry: id })
  return (
    <div className={styles.view + ' ' + css.workspace} data-view="themes">
      <Link className={css.back} href={back}>
        ← Recurring issues
      </Link>
      <header className={css.head}>
        <div>
          <EditorialTitle level={1} lead={first} accent={rest.join(' ')} />
          <p>
            {scope.location?.name} · {categoryLabel(issue.category)} · {status}
            {scope.locations.length > 1 && (
              <>
                {' '}
                ·{' '}
                <Link href={dashboardUrl(path, scope.query, { location: 'all', across: issue.pattern })}>
                  Compare locations
                </Link>
              </>
            )}
          </p>
        </div>
        {getPlanLimits(scope.account.plan).sentiment && issue.count >= 2 && (
          <InvestigateIssue query={query} />
        )}
      </header>
      {scope.q.notice && (
        <p role="status" className={css.notice}>
          {scope.q.notice === 'criteria'
            ? 'The evidence or lifecycle requirements for this change have not been met.'
            : scope.q.notice === 'draft'
              ? 'The approved playbook and its supporting feedback were saved. The additional plan draft is unavailable.'
              : 'This issue changed. Review its latest status.'}
        </p>
      )}
      <nav className={css.mobileNav} aria-label="Issue sections">
        <a href="#supporting-feedback">Supporting feedback</a>
        <a href="#issue-context">Resolution and context</a>
      </nav>
      <div className={css.layout}>
        <div className={css.column}>
          <section className={css.paper}>
            <div className={css.sectionHead}>
              <h2>Reporting frequency</h2>
              <span>
                {dateLabel(scope.start)} – {dateLabel(scope.end)}
              </span>
            </div>
            <div className={css.body}>
        {issue.count>=2 && <CitationButton citation={{type:'issue',id:issue.pattern,location:issue.location,start:scope.start,end:scope.end}}>Inspect reporting frequency</CitationButton>}
              <div className={css.metric}>
                <strong>{rate(issue.count, issue.total)}</strong>
                <span>
                  {issue.count} of {issue.total} first-party submissions
                  <br />
                  {frequency(issue, scope.q.range !== 'all')}
                </span>
              </div>
              <span className={css.chartLabel}>Share of submissions · scale 0–{Math.ceil(max)}%</span>
              <div
                className={css.chart}
                role="img"
                aria-label={
                  'Share of responses reporting this issue from ' +
                  scope.start +
                  ' to ' +
                  scope.end +
                  '. Exact counts follow.'
                }
              >
                {points.map((b) => (
                  <div key={b.day} title={b.day + ' · ' + b.matches + ' of ' + b.total}>
                    <i
                      style={{ height: (b.total ? (((b.matches / b.total) * 100) / max) * 100 : 0) + '%' }}
                    />
                  </div>
                ))}
              </div>
              <div className={css.axis}>
                <span>{dateLabel(scope.start)}</span>
                <span>{dateLabel(scope.end)}</span>
              </div>
              <details>
                <summary>Counts and comparison</summary>
                <p>
                  Each submission counts once. Direction requires at least 20 responses in each period and
                  non-overlapping 95% Wilson intervals. Comparisons pause when more than 10% of responses in
                  either period still need analysis.
                </p>
                {scope.q.range !== 'all' && (
                  <p>
                    Previous equal period · {issue.prior} of {issue.priorTotal} submissions (
                    {rate(issue.prior, issue.priorTotal)}).
                  </p>
                )}
                <dl className={css.counts}>
                  {points.map((b) => (
                    <div key={b.day}>
                      <dt>
                        {b.day}
                        {b.through ? ' – ' + b.through : ''}
                      </dt>
                      <dd>
                        {b.matches} / {b.total}
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>
            </div>
          </section>
          <section className={css.paper}>
            <div className={css.sectionHead}>
              <h2 id="supporting-feedback">Supporting feedback</h2>
              <span>{issue.count} submissions</span>
            </div>
            {rows.map((r) => (
              <article className={css.source} key={r.id}>
                <div>
                  <span>
                    {dateLabel(r.day)} · {r.rating}/5
                  </span>
                  <CitationButton citation={{type:"feedback",id:r.id,location:issue.location}}>Inspect submission</CitationButton>{" "}
                  <Link href={evidenceLink(r.id)}>Open original ↗</Link>
                </div>
                <blockquote>{r.passage}</blockquote>
                {r.passage !== r.comment && (
                  <details>
                    <summary>Full submission</summary>
                    <p>{r.comment}</p>
                  </details>
                )}
              </article>
            ))}
            {!rows.length && <p className={css.body}>No matching observations in this period.</p>}
            {issue.count > 10 && (
              <nav className={css.pager} aria-label="Evidence pages">
                {page > 1 && (
                  <Link href={dashboardUrl(path, scope.q, { evidencePage: String(page - 1) })}>Previous</Link>
                )}
                Page {page} of {Math.ceil(issue.count / 10)}
                {page * 10 < issue.count && (
                  <Link href={dashboardUrl(path, scope.q, { evidencePage: String(page + 1) })}>Next</Link>
                )}
              </nav>
            )}
          </section>
        </div>
        <aside id="issue-context" className={css.column} aria-label="Issue context">
          <section className={css.paper}>
            <div className={css.sectionHead}>
              <h2>Resolution and actions</h2>
            </div>
            <div className={css.body}>
              <strong>{status}</strong>
              {issue.count>=2 && <p><Link href={dashboardUrl('/dashboard/playbooks',{generate:'1',pattern:issue.pattern,location:issue.location,start:scope.start,end:scope.end})}>Draft playbook from this issue</Link></p>}
              <p>{issue.count>=2 && <><Link href={dashboardUrl('/dashboard/corrective-actions',query,{new:'1'})}>Draft corrective action</Link> · <Link href={dashboardUrl('/dashboard/workflows',{edit:'1',location:issue.location,pattern:issue.pattern})}>Configure feedback workflow</Link> · </>}<Link href={dashboardUrl('/dashboard/corrective-actions',{location:issue.location,pattern:issue.pattern})}>View linked actions</Link></p>
              {plan?.archived_at && <p>Archived playbook · {plan.dashboard_plan?.title || plan.theme}</p>}
              {plan && !plan.archived_at && (
                <Link
                  href={dashboardUrl('/dashboard/playbooks', { location: issue.location, plan: plan.id })}
                >
                  {plan.dashboard_plan?.title || plan.theme} ↗
                </Link>
              )}
              {(!latest || status === 'Reopened') && issue.count >= 2 && (
                <>
                  <details>
                    <summary>Review corrective action</summary>
                    <p>
                      Use the {categoryLabel(issue.category).toLowerCase()} playbook at {scope.location?.name}
                      . Approval creates or links the location’s category plan and saves the submissions
                      supporting this issue.
                    </p>
                    <form action={eventForm('Action in progress')}>
                      <FormButton requireHydration>Approve and link playbook</FormButton>
                    </form>
                  </details>
                </>
              )}
              {['Detected', 'Under investigation', 'Action in progress', 'Reopened'].includes(status) &&
                issue.count >= 2 && (
                  <form action={eventForm('Monitoring')}>
                    <FormButton requireHydration>Start monitoring</FormButton>
                  </form>
                )}
              {followup && (
                <p>
                  {followup.matches} of {followup.total} submissions since{' '}
                  {status === 'Resolved' ? 'verification' : 'monitoring began'}.{' '}
                  {status === 'Monitoring' && (
                    <>
                      Baseline · {followup.baseline} of {followup.baselineTotal}.{' '}
                    </>
                  )}
                  {followup.pending > 0 && <>{followup.pending} awaiting analysis.</>}
                </p>
              )}
              {status === 'Monitoring' && (
                <details>
                  <summary>Review resolution</summary>
                  <p>
                    Confirm after seven days, at least 20 responses in both samples, completed follow-up
                    analysis and a lower reported share.
                  </p>
                  <form action={eventForm('Resolved')}>
                    <label>
                      Reason for resolution
                      <textarea name="note" required minLength={3} maxLength={800} />
                    </label>
                    <FormButton requireHydration>Confirm improvement</FormButton>
                  </form>
                </details>
              )}
              {status === 'Monitoring' &&
                followup?.baselineTotal < 20 &&
                issue.total >= 20 &&
                issue.count >= 2 && (
                  <form action={eventForm('Monitoring')}>
                    <FormButton requireHydration>Use current period as a new baseline</FormButton>
                  </form>
                )}
              {status === 'Resolved' && (
                <form action={eventForm('Reopened')}>
                  <p>Reopening requires two further matching submissions after verification.</p>
                  <FormButton requireHydration>Reopen issue</FormButton>
                </form>
              )}
            </div>
          </section>
          <section className={css.paper}>
            <div className={css.sectionHead}>
              <h2>Investigation history</h2>
            </div>
            <div className={css.body}>
              {report?.status === 'complete' && (
                <details>
                  <summary>Read latest findings</summary>
                  <OperationalAnswer answer={report.answer} streaming={false} sources={report.evidence.sources} findings={report.evidence.findings} />
                </details>
              )}
              {report && report.status !== 'complete' && <small>Latest run · {report.status}</small>}
              {issue.investigations.length ? (
                issue.investigations.map((t) => (
                  <Link key={t.id} href={'/dashboard/assistant?conversation=' + t.id}>
                    {t.title} · {dateLabel(t.updated_at)} ↗
                  </Link>
                ))
              ) : (
                <p>No saved investigation. Contributing factors have yet to be assessed.</p>
              )}
            </div>
          </section>
          <section className={css.paper}>
            <div className={css.sectionHead}>
              <h2>Business context</h2>
            </div>
            <div className={css.body}>
              {context.length ? (
                context.map((s) => (
                  <details key={s.href}>
                    <summary>{s.label}</summary>
                    <p>{s.detail}</p>
                    <CitationButton citation={sourceCitation(s)}>Inspect source</CitationButton>
                  </details>
                ))
              ) : (
                <p>No matching approved guidance was found for this issue.</p>
              )}
            </div>
          </section>
          <section className={css.paper}>
            <div className={css.sectionHead}>
              <h2>Issue timeline</h2>
            </div>
            <div className={css.body}>
              {issue.events.map((e) => (
                <div key={e.id}>
                  <strong>{e.stage}</strong>
                  <small>
                    {dateLabel(e.at)}
                    {e.note ? ' · ' + e.note : ''} ·{' '}
                    <Link
                      href={
                        dashboardUrl(path, scope.q, { snapshot: String(e.id), sourcesPage: undefined }) +
                        '#saved-observations'
                      }
                    >
                      Saved evidence
                    </Link>
                  </small>
                </div>
              ))}
              {issue.last && (
                <div>
                  <strong>Latest observation</strong>
                  <small>{dateLabel(issue.last)}</small>
                </div>
              )}
              {issue.first && (
                <div>
                  <strong>First in this period</strong>
                  <small>{dateLabel(issue.first)}</small>
                </div>
              )}
            </div>
          </section>
          {chosen && (
            <section id="saved-observations" className={css.paper}>
              <div className={css.sectionHead}>
                <h2>Saved evidence</h2>
              </div>
              <div className={css.body}>
                <p>
                  {chosen.stage} · {dateLabel(chosen.at)} · {chosen.total} total submissions
                </p>
                {(saved ?? []).slice(0, 10).map((r: { id: string; at: string; passage: string }) => (
                  <div key={r.id}>
                    <CitationButton citation={{type:"feedback",id:r.id,location:issue.location}}>Inspect saved source</CitationButton>
                    <Link href={evidenceLink(r.id, true)}>Open original · {dateLabel(r.at)}</Link>
                  </div>
                ))}
                {!saved?.length && <p>No matching observations on this page.</p>}
                {snapshotPage > 1 && (
                  <Link
                    href={
                      dashboardUrl(path, scope.q, { sourcesPage: String(snapshotPage - 1) }) +
                      '#saved-observations'
                    }
                  >
                    Previous saved observations
                  </Link>
                )}
                {saved?.length > 10 && (
                  <Link
                    href={
                      dashboardUrl(path, scope.q, { sourcesPage: String(snapshotPage + 1) }) +
                      '#saved-observations'
                    }
                  >
                    Next saved observations
                  </Link>
                )}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
