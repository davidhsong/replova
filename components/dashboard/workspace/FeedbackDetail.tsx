import { CitationButton } from '@/components/dashboard/evidence/CitationButton'
import Link from 'next/link'
import { editFeedback } from '@/app/dashboard/pilot-actions'
import { createDashboardPlan, markFeedbackReviewed } from '@/app/dashboard/workspace-actions'
import { checked } from '@/lib/pilot/access'
import { localDay, statusText } from '@/lib/pilot/workflow'
import {
  dashboardUrl,
  shiftDay,
  type FeedbackRow,
  type WorkspaceScope,
} from '@/lib/workspaceFeedback'
import { getPlanLimits } from '@/lib/planLimits'
import { FormButton } from './FormButton'
import css from './FeedbackInbox.module.css'
import type { Issue } from '@/lib/recurringIssues'

export const processingLabels = {
  ready: 'Complete',
  working: 'In progress',
  pending: 'Pending',
  failed: 'Failed',
}
export function deviceLabel(row: FeedbackRow) {
  return row.source === 'yelp'
    ? row.demo_device_name
      ? 'Demo placement · ' + row.demo_device_name
      : 'Historical demo feedback'
    : row.device_name || row.placement || 'Device unavailable'
}

export async function FeedbackDetail({
  row,
  scope,
  issues,
}: {
  row: FeedbackRow
  scope: WorkspaceScope
  issues: Issue[]
}) {
  const praise = row.themes.filter((t) => t.polarity === 'praise')
  const concerns = row.themes.filter((t) => t.polarity !== 'praise')
  const categories = [...new Map(concerns.map((t) => [t.key, t.name])).entries()]
  const [books, activation, patterns] = await Promise.all([
    categories.length
      ? scope.admin
          .from('issue_playbooks')
          .select('id,category_id,theme,dashboard_plan,state')
          .eq('location_id', row.location_id)
          .eq('is_test', false)
          .is('archived_at', null)
          .in(
            'category_id',
            categories.map(([key]) => key),
          )
          .order('created_at', { ascending: false })
          .then(checked)
      : [],
    row.analysis_status !== 'ready'
      ? scope.admin
          .from('tap_enabled_analysis_locations')
          .select('remaining_claims,enabled_from')
          .eq('location_id', row.location_id)
          .maybeSingle()
          .then(checked)
      : null,
    concerns.length ? scope.admin.rpc('recurring_observations',{p_locations:[row.location_id],p_start:scope.start,p_end:scope.end})
      .select('pattern').eq('id',row.id).then(checked):[],
  ])
  const scheduled =
    activation &&
    activation.remaining_claims !== 0 &&
    (activation.remaining_claims === null ||
      Date.parse(row.created_at) >= Date.parse(activation.enabled_from))
  const period = { ...scope.query, location: row.location_id }
  const day = localDay(row.zone, new Date(row.created_at))
  const date = (at: string) =>
    new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: row.zone }).format(
      new Date(at),
    )
  const cap = getPlanLimits(scope.account.plan).sentiment
  const status = !row.comment ? 'Rating only' : processingLabels[row.analysis_status]
  return (
    <div className={css.detailBody}>
      <section>
        <div className={css.sectionLead}>
          <h3>Original feedback</h3>
          {row.urgent && <strong className={css.attention}>Needs attention</strong>}
          <b className={css.score} data-rating={row.rating}>
            ★ {row.rating}/5
          </b>
        </div>
        <CitationButton citation={{type:'feedback',id:row.id,location:row.location_id}}>Inspect submission</CitationButton>
        <blockquote>{row.comment || 'No written comment.'}</blockquote>
        <Link href={dashboardUrl('/dashboard/corrective-actions',{new:'1',location:row.location_id,feedback:row.id})}>Draft corrective action</Link>
        <dl className={css.metadata}>
          <dt>Received</dt>
          <dd>
            {row.original_review_date || date(row.created_at)} ·{' '}
            {row.original_review_date ? 'Time unknown' : row.zone}
          </dd>
          <dt>Location</dt>
          <dd>{row.location}</dd>
          <dt>Source</dt>
          <dd>{row.source === 'yelp' ? 'Historical demo feedback' : 'Anonymous device submission'}</dd>
          <dt>Device</dt>
          <dd>{deviceLabel(row)}</dd>
          {row.placement && (
            <>
              <dt>Placement</dt>
              <dd>{row.placement}</dd>
            </>
          )}
          {row.partial_transcription && (
            <>
              <dt>Coverage</dt>
              <dd>Partial transcription</dd>
            </>
          )}
        </dl>
        <div className={css.actions}>
          <form action={markFeedbackReviewed.bind(null, row.id, period)}>
            <input type="hidden" name="reviewed" value={row.reviewed_at ? '' : '1'} />
            <FormButton requireHydration primary>
              {row.reviewed_at ? 'Mark to review' : 'Mark reviewed'}
            </FormButton>
          </form>
          {cap && (
            <Link
              href={dashboardUrl('/dashboard/assistant', {
                location: row.location_id,
                start: shiftDay(day, -6),
                end: day,
                feedback: row.id,
              })}
            >
              Investigate with Replova AI ↗
            </Link>
          )}
        </div>
      </section>
      <section>
        <div className={css.sectionLead}>
          <h3>Feedback analysis</h3>
          <small>{status}</small>
        </div>
        {row.analysis_status === 'ready' && row.comment ? (
          <>
            {row.analysis_summary && (
              <p>
                <strong>AI summary</strong>
                <br />
                {row.analysis_summary} <CitationButton citation={{type:"feedback",id:row.id,location:row.location_id}} finding={row.analysis_summary}>Original feedback</CitationButton>
              </p>
            )}
            {cap && row.sentiment && <p className={css.sentiment}>Comment sentiment · {row.sentiment}</p>}
            {(
              [
                ['Reported strengths', praise],
                ['Reported concerns', concerns],
              ] as const
            ).map(
              ([label, items]) =>
                items.length > 0 && (
                  <div key={label} className={css.observations}>
                    <h4>{label}</h4>
                    <ul>
                      {items.map((t, i) => (
                        <li key={i}>
                          <strong>{t.name}</strong>
                          {t.excerpt && row.comment.includes(t.excerpt) && <><q>{t.excerpt}</q>{" "}<CitationButton citation={{type:"feedback",id:row.id,location:row.location_id,offset:row.comment.indexOf(t.excerpt),length:Math.min(2000,t.excerpt.length)}} finding={t.name}>Passage</CitationButton></>}
                        </li>
                      ))}
                    </ul>
                  </div>
                ),
            )}
            {!row.themes.length && <p>{row.general_theme || 'No specific topics identified.'}</p>}
            <details className={css.correction}>
              <summary>Correct topics</summary>
              <form action={editFeedback.bind(null, row.location_id, row.id)}>
                <label>
                  Concern topics, separated by commas
                  <input
                    name="themes"
                    maxLength={650}
                    defaultValue={[...new Set(concerns.map((t) => t.name))].join(', ')}
                  />
                </label>
                <label>
                  Praise topics, separated by commas
                  <input
                    name="praise"
                    maxLength={650}
                    defaultValue={[...new Set(praise.map((t) => t.name))].join(', ')}
                  />
                </label>
                <FormButton requireHydration>Save correction</FormButton>
              </form>
            </details>
          </>
        ) : (
          <p>
            {!row.comment
              ? 'There is no comment to analyze.'
              : row.analysis_status === 'failed'
                ? 'The analysis attempt failed. The original submission is available above.'
                : row.analysis_status === 'working'
                  ? 'Analysis is in progress.'
                  : scheduled
                    ? 'The comment is waiting for analysis.'
                    : 'Analysis is not scheduled for this response.'}
          </p>
        )}
        {row.analysis_status === 'failed' && scheduled && (
          <form action={editFeedback.bind(null, row.location_id, row.id)}>
            <input type="hidden" name="feedbackOperation" value="retry" />
            <FormButton requireHydration>Retry analysis</FormButton>
          </form>
        )}
      </section>
      {categories.length > 0 && (
        <section>
          <h3>Issues and corrective actions</h3>
          {categories.map(([key, name]) => {
            const related = issues.filter(i=>i.count>=2 && i.location===row.location_id && i.category===key &&
              Array.isArray(patterns) && patterns.some(o=>o.pattern===i.pattern))
            const plans = books?.filter((b) => b.category_id === key) ?? []
            return (
              <div key={key} className={css.issue}>
                <strong>{name}</strong>
                {related.map(i=>(
                  <Link key={i.pattern} href={dashboardUrl('/dashboard/themes', period, { pattern:i.pattern })}>
                    View recurring issue · {i.title} · {i.count} submissions
                  </Link>
                ))}
                {plans.map((book) => (
                  <div className={css.plan} key={book.id}>
                    <Link href={dashboardUrl('/dashboard/playbooks', period, { theme: key, plan: book.id })}>
                      View plan · {book.dashboard_plan?.title || book.theme}
                    </Link>
                    {book.dashboard_plan?.recommendation && (
                      <p>Proposed action · {book.dashboard_plan.recommendation}</p>
                    )}
                    {book.state?.stage && <small>Next step · {statusText(book.state)}</small>}
                  </div>
                ))}
                {!plans.length && (
                  <form action={createDashboardPlan.bind(null, period)}>
                    <input type="hidden" name="theme" value={key} />
                    <FormButton requireHydration>Create corrective plan</FormButton>
                  </form>
                )}
              </div>
            )
          })}
        </section>
      )}
      <section>
        <h3>Processing history</h3>
        <dl className={css.metadata}>
          <dt>{row.imported_at ? 'Imported' : 'Saved'}</dt>
          <dd>{date(row.imported_at ?? row.created_at)}</dd>
          {row.analysis_started_at && (
            <>
              <dt>Last attempt</dt>
              <dd>{date(row.analysis_started_at)}</dd>
            </>
          )}
          {row.analysis_finished_at && (
            <>
              <dt>Attempt ended</dt>
              <dd>{date(row.analysis_finished_at)}</dd>
            </>
          )}
          {!!row.attempts && (
            <>
              <dt>Attempts</dt>
              <dd>{row.attempts}</dd>
            </>
          )}
          {row.topics_corrected_at && (
            <>
              <dt>Topics corrected</dt>
              <dd>{date(row.topics_corrected_at)}</dd>
            </>
          )}
          <dt>Review</dt>
          <dd>{row.reviewed_at ? 'Reviewed · ' + date(row.reviewed_at) : 'To review'}</dd>
        </dl>
      </section>
    </div>
  )
}
