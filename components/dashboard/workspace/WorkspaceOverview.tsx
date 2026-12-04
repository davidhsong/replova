import { CitationButton } from '@/components/dashboard/evidence/CitationButton'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { DashboardPanelLink } from '@/components/dashboard/shell/DashboardNavigation'
import { feedbackPage, share, shiftDay, signed, workspaceScope, workspaceSummary, type WorkspaceScope, type Summary, type FeedbackRow } from '@/lib/workspaceFeedback'
import type { Query } from '@/lib/pilot/feedback'
import { chartPeriods, dayColumns } from './Charts'
import { CollapsibleChart, TrendChart } from './TrendChart'
import { Card, Empty, EvidenceLink, ScopeBar, ViewFilters, styles } from './ViewParts'

export async function WorkspaceOverview({ query }: { query: Query }) {
  const scope = await workspaceScope(query)
  const { days, topics, urgent } = await workspaceSummary(scope)
  const leader = [...topics].sort((a,b) => b.concern - a.concern).find(topic => topic.concern)
  const visits = leader ? await feedbackPage({ ...scope, q: { theme: leader.key, polarity: 'concern', written: '1' } }, 0, 1) : null
  return <OverviewView scope={scope} summary={{ days, topics, urgent }} example={visits?.rows[0]} />
}

export function OverviewView({ scope, summary, example, preview }: {
  scope: Pick<WorkspaceScope,'location'|'locations'|'q'|'query'|'start'|'end'|'days'>
  summary: Pick<Summary,'days'|'topics'|'urgent'>
  example?: Pick<FeedbackRow,'id'|'comment'>
  preview?: boolean
}) {
  const { days,topics,urgent } = summary
  const current = days.filter(d => d.day >= scope.start)
  const prior = days.filter(d => d.day < scope.start)
  const sum = (rows: typeof days, key: 'n' | 'points' | 'high') => rows.reduce((n, row) => n + row[key], 0)
  const total = sum(current, 'n'), previous = sum(prior, 'n')
  const average = total ? sum(current, 'points') / total : 0
  const previousAverage = previous ? sum(prior, 'points') / previous : 0
  const ranked = [...topics].sort((a, b) => b.concern - a.concern)
  const leader = ranked.find(topic => topic.concern)
  const changes = topics.map(topic => ({ ...topic, change: share(topic.concern, total) - share(topic.prior, previous) }))
    .sort((a, b) => b.change - a.change)
  const movers = [changes.find(t => t.change > 0), changes.findLast(t => t.change < 0)].filter(t => t !== undefined)
  const maximum = Math.max(1, ...topics.flatMap(t => [t.praise,t.concern]))
  const longRange = scope.days > 90 ? chartPeriods(scope.start, scope.days) : null
  if (longRange) for (const day of current) {
    const column = longRange.columns[longRange.index(day.day)]
    if (column) {
      column.values[0] += day.high
      column.values[1] += day.mid
      column.values[2] += day.low
    }
  }
  const columns = longRange?.columns ?? dayColumns(scope.start, scope.days, current)
  const ratingLabels = ['4–5 stars', '3 stars', '1–2 stars']
  return <div className={styles.view} data-view="overview">
    <EditorialTitle level={1} lead="Command" accent="center" />
    <ViewFilters path={preview ? '#overview' : '/dashboard'} scope={scope}><ScopeBar scope={scope} comparison="prior" allowAllDates={!preview} /></ViewFilters>
    {leader && <aside className={styles.recommendation}>
      <span aria-hidden="true">↗</span>
      <p><strong>{leader.name}</strong> appeared in {leader.concern} of {total} responses. Review the comments with your team.</p>
      {!preview && <EvidenceLink scope={scope} query={{ theme: leader.key, polarity: 'concern' }}>View evidence</EvidenceLink>}
    </aside>}
    <div className={styles.overviewGrid}>
      <Card title="Customer experience" description={total ? `${Math.round(share(sum(current, 'high'), total))}% of respondents rated their visit 4 or 5 stars.` : 'Ratings and responses for the selected period'}>
        <div className={styles.metrics}>
          <div><strong>{total.toLocaleString()}</strong>{previous > 0 && <small>{signed(total - previous)}<br /><span>vs. prior {scope.days} days</span></small>}<p>Feedback submissions</p></div>
          <div><strong>{total ? average.toFixed(1) : '—'}</strong>{total > 0 && <span> / 5</span>}{previous > 0 && total > 0 && <small>{signed(average - previousAverage, 1)}<br /><span>vs. prior {scope.days} days</span></small>}<p>Average rating</p></div>
        </div>
        {!preview && <CitationButton citation={{type:'metric',id:'ratings',location:scope.location?.id || 'all',start:scope.start,end:scope.end}}>Inspect rating calculation</CitationButton>}
        <CollapsibleChart inline title="Ratings over time" description={longRange ? `Responses per ${longRange.interval}-day interval` : 'Daily responses'}>
            <TrendChart columns={columns} series={ratingLabels.map((name, index) => ({ id: name, name, values: columns.map(column => column.values[index]) }))}
              label="Rating distribution over time" />
          </CollapsibleChart>
      </Card>
      <Card title="What changed in customer feedback">
        <div className={styles.changes}>
          {scope.q.range !== 'all' && <p>See which concerns made up more or less of your feedback than in the previous {scope.days} {scope.days === 1 ? 'day' : 'days'}.</p>}
          {total && previous && movers.length ? <ul className={styles.concernChanges}>
            {movers.map(topic => {
              const rising = topic.change > 0
              const countChanged = topic.concern !== topic.prior
              const conflictingCounts = rising ? topic.concern < topic.prior : topic.concern > topic.prior
              return <li key={topic.key}>
                <div className={styles.concernTitle}>
                  <h3>{topic.name}</h3>
                  <span data-direction={rising ? 'up' : 'down'}>{rising ? 'More common in feedback' : 'Less common in feedback'}</span>
                </div>
                <dl className={styles.concernCounts}>
                  <div><dt>Previous period</dt><dd><strong>{topic.prior} of {previous}</strong> responses</dd></div>
                  <div><dt>Selected period</dt><dd><strong>{topic.concern} of {total}</strong> responses</dd></div>
                </dl>
                {(!countChanged || conflictingCounts) && <p>Mentions {countChanged ? rising ? 'fell' : 'rose' : 'stayed the same'}. You received {total < previous ? 'fewer' : 'more'} responses overall.</p>}
                <p>{rising ? 'Read the comments for a recurring problem and pick one fix to try.'
                  : 'Keep monitoring this concern and check whether any recent changes may have helped.'}</p>
                <EvidenceLink scope={scope} query={{ theme: topic.key, polarity: 'concern', range: 'custom', ...(!topic.concern && {
                  start: shiftDay(scope.start, -scope.days), end: shiftDay(scope.start, -1),
                }) }}>{topic.concern ? 'Read related feedback' : 'Read feedback from the previous period'}</EvidenceLink>
              </li>
            })}
          </ul> : <Empty>{scope.q.range === 'all' ? 'Choose a shorter date range to compare with a previous period.' : total && previous ? 'No concern took up a larger or smaller share of feedback in this comparison.'
            : 'You’ll see a comparison once both periods have customer feedback.'}</Empty>}
        </div>
      </Card>
        <Card title="What customers mention" description="Most-mentioned topics in written feedback">
          {topics.some(t => t.praise || t.concern) ? <>
            <ul className={styles.topicBars}>{topics.filter(t => t.praise || t.concern).slice(0, 5).map(t =>
              <li key={t.key}>
                <DashboardPanelLink href={'/dashboard/themes?' + new URLSearchParams({ location: scope.location?.id ?? 'all', start: scope.start, end: scope.end, theme: t.key })}>{t.name}</DashboardPanelLink>
                <div className={styles.barPair}>{[['Praise', t.praise], ['Concerns', t.concern]].map(([label, count]) =>
                  <div key={label} title={label + ': ' + count}><i style={{ width: (Number(count) / maximum * 100) + '%' }} /><span aria-label={label + ': ' + count}>{count}</span></div>)}</div>
              </li>)}</ul>
            <div className={styles.barKey}><span>Praise</span><span>Concerns</span></div><p className={styles.note}>A response can mention more than one topic.</p>
          </> : <Empty>Customer themes will appear as written feedback is analyzed.</Empty>}
        </Card>
        <Card title="Where to focus next" description={leader ? `${leader.name} drew the most concerns (${leader.concern} of ${total} responses).` : undefined}>
          {urgent.length > 0 && <div className={styles.urgent}><strong>Urgent feedback</strong>
            {urgent.map((item, i) => <EvidenceLink key={item.id} scope={scope} query={{ entry: item.id }}>Open urgent response {i + 1}</EvidenceLink>)}</div>}
          {leader ? <div className={styles.inset}>
            <h3>Review {leader.name.toLowerCase()} with the team</h3>
            <p>Read supporting responses and choose an action to test.</p>
            {example && <blockquote><EvidenceLink scope={scope} query={{ entry: example.id }}>{example.comment}</EvidenceLink></blockquote>}
            <EvidenceLink scope={scope} query={{ theme: leader.key, polarity: 'concern' }}>Read supporting comments</EvidenceLink>
          </div> : <Empty>{total ? 'No analyzed concerns in this period.' : 'Collect customer feedback to identify your next opportunity.'}</Empty>}
          {!preview && !scope.locations.length && <DashboardPanelLink className={styles.button} href="/dashboard/devices?setup=open">Create a location and set up a device</DashboardPanelLink>}
        </Card>
    </div>

  </div>
}
