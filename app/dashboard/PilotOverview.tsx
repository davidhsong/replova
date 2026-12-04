import { FeedbackTrend, MetricTable } from '@/components/dashboard/shell/FeedbackTrend'
import layout from '@/components/dashboard/shell/Overview.module.css'
import Link from 'next/link'
import { checked, pilotContext } from '@/lib/pilot/access'
import { rankPlacements } from '@/lib/pilot/placements'
import { reportedThemes } from '@/lib/pilot/flow'
import { period, filterUrl, placementData } from '@/lib/pilot/feedback'
import { statusText, type Book } from '@/lib/pilot/workflow'
import { Setup } from './PilotSetup'
export default async function PilotOverview() {
  const ctx = await pilotContext()
  const l = ctx.location
  if (!l) return <Setup name={ctx.workspace.name} />
  const [{ data, start, end }, books, urgent, placards, contributions, scope] = await Promise.all([
    period(ctx, {}),
    ctx.admin
      .from('issue_playbooks')
      .select('*')
      .eq('location_id', l.id)
      .eq('is_test', false)
      .is('archived_at', null)
      .order('created_at', { ascending: false })
      .limit(5)
      .returns<Book[]>(),
    ctx.admin
      .from('tap_feedback')
      .select('id,comment,created_at,themes')
      .eq('location_id', l.id)
      .eq('is_test', false)
      .eq('urgent', true)
      .order('created_at', { ascending: false })
      .limit(3),
    ctx.admin
      .from('tap_placards')
      .select('id')
      .eq('location_id', l.id)
      .is('revoked_at', null)
      .limit(1),
    placementData(ctx.admin,l,{}),
    ctx.admin.from('tap_analysis_locations').select('enabled,remaining_claims').eq('location_id',l.id).maybeSingle(),
  ])
  const analysis = checked(scope)
  const items = checked(books) ?? [],
    alerts = checked(urgent) ?? [],
    top = data.ranked[0],
    ready = checked(placards)?.length
  return (
    <div className={layout.overview}>
      <h1>Overview</h1>
      <nav className={layout.tabs} aria-label="Location views">
        <Link aria-current="page" href="/dashboard">Overview</Link>
        <Link href="/dashboard/feedback">Feedback</Link>
        <Link href="/dashboard/playbooks">Playbooks</Link>
      </nav>
      <div className={layout.filter}><span>{l.name}</span><span>Last 30 days</span><span>Customer visits</span></div>
      <Link href={filterUrl({ location:l.id,start,end })+'#placements'}>{rankPlacements(contributions,'placement').message} View feedback by placement</Link>
      <div className={layout.columns}>
        <section className={layout.card}>
          <h2 className={layout.sectionTitle}>Recent rating trend</h2>
          <FeedbackTrend ratings={data.rows.map(row => row.rating).reverse()} />
          <h3>{alerts.length ? 'Urgent feedback' : top ? 'Most mentioned issue' : data.total ? 'Customer feedback' : ready ? 'Your Tap is ready' : 'Collect your first visit'}</h3>
          {alerts.map((a) => {
            const d = new Date(a.created_at).toLocaleDateString('en-CA', {
              timeZone: l.pilot_timezone,
            })
            return (
              <Link
                className="pilot-list-link"
                key={a.id}
                href={filterUrl({ location: l.id, start: d, end: d, entry: a.id }) + '#entry-' + a.id}
              >
                {a.comment || 'Open urgent feedback'}
              </Link>
            )
          })}
          {top && (
            <Link className="issue-bar" href={filterUrl({ location: l.id, theme: top.category })}>
              <strong>{top.theme}</strong>{' · '}
              {top.n} of {data.total} submissions{' '}
              <meter max={data.total} value={top.n} />
            </Link>
          )}
          {!top && !alerts.length && data.total > 0 && <p><Link href="/dashboard/feedback">Read the latest customer feedback</Link></p>}
          {!top && !alerts.length && !data.total && (
            <>
              <p>
                {ready
                  ? 'Test your form, then put the placard where customers can reach it.'
                  : 'Create a Tap link and a printable QR code.'}
              </p>
              <Link className="pilot-button" href="/dashboard/tap">
                {ready ? 'Open your Tap' : 'Set up your Tap'}
              </Link>
            </>
          )}
        </section>
        <MetricTable rows={[
          ['Customer submissions', data.total],
          ['Reported themes', reportedThemes(data.ranked.length, data.leaves, !!analysis?.enabled, analysis?.remaining_claims === 0)],
          ['Recent ratings shown', data.rows.length],
        ]} />
      </div>
      {!analysis?.enabled && <Link href="/dashboard/settings#feedback">Analysis is off · Manage feedback settings</Link>}
      <section className={layout.list}>
        <h2 className={layout.sectionTitle}>Playbook activity</h2>
        {items.map((b) => (
          <Link key={b.id} className="pilot-list-link" href={'/dashboard/playbooks/' + b.id}>
            <strong>{b.theme}</strong>
            {statusText(b.state)}
            {b.state.followUp ? ' · Follow up ' + b.state.followUp : ''}
          </Link>
        ))}
        {!items.length && (
          <p>
            {top
              ? 'Review the evidence and start a quarterly plan.'
              : 'Your first plan appears once a recurring issue is saved.'}{' '}
            <Link href="/dashboard/playbooks">Open Playbooks</Link>
          </p>
        )}
      </section>
      <Link href="/dashboard/reviews">Open Google review center</Link>
    </div>
  )
}
