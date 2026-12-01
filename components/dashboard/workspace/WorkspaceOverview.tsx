import Link from 'next/link'
import { feedbackPage, percent, share, signed, workspaceScope, workspaceSummary } from '@/lib/workspaceFeedback'
import type { Query } from '@/lib/pilot/feedback'
import { Chart, dayColumns, Legend } from './Charts'
import { Card, Empty, EvidenceLink, ScopeBar, ViewFilters, styles } from './ViewParts'

export async function WorkspaceOverview({ query }: { query: Query }) {
  const scope = await workspaceScope(query)
  const { days, topics, urgent } = await workspaceSummary(scope)
  const current = days.filter(d => d.day >= scope.start)
  const prior = days.filter(d => d.day < scope.start)
  const sum = (rows: typeof days, key: 'n' | 'points' | 'high') => rows.reduce((n, row) => n + row[key], 0)
  const total = sum(current, 'n'), previous = sum(prior, 'n')
  const average = total ? sum(current, 'points') / total : 0
  const previousAverage = previous ? sum(prior, 'points') / previous : 0
  const ranked = [...topics].sort((a, b) => b.concern - a.concern)
  const leader = ranked.find(topic => topic.concern)
  const visits = leader ? await feedbackPage({ ...scope, q: { theme: leader.key, polarity: 'concern', written: '1' } }, 0, 1) : null
  const example = visits?.rows[0]
  const changes = topics.map(topic => ({ ...topic, change: share(topic.concern, total) - share(topic.prior, previous) }))
    .sort((a, b) => b.change - a.change)
  const movers = [changes.find(t => t.change > 0), changes.findLast(t => t.change < 0)].filter(t => t !== undefined)
  const maximum = Math.max(1, ...topics.flatMap(t => [t.praise,t.concern]))
  return <div className={styles.view} data-view="overview">
    <h1 className={styles.srOnly}>Overview</h1>
    <ViewFilters path="/dashboard" scope={scope}><ScopeBar scope={scope} comparison="prior" /></ViewFilters>
    <div className={styles.columns}>
      <Card title="Customer experience" description={total ? `${Math.round(share(sum(current, 'high'), total))}% of respondents rated their visit 4 or 5 stars.` : 'Ratings and responses for the selected period'}>
        <div className={styles.metrics}>
          <div><strong>{total.toLocaleString()}</strong>{previous > 0 && <small>{signed(total - previous)}<br /><span>vs. prior {scope.days} days</span></small>}<p>Feedback submissions</p></div>
          <div><strong>{total ? average.toFixed(1) : '—'}</strong>{total > 0 && <span> / 5</span>}{previous > 0 && total > 0 && <small>{signed(average - previousAverage, 1)}<br /><span>vs. prior {scope.days} days</span></small>}<p>Average rating</p></div>
        </div>
        <Chart columns={dayColumns(scope.start, scope.days, current)} label="Daily rating distribution" />
        <Legend labels={['4–5 stars', '3 stars', '1–2 stars']} />
        <div className={styles.section}>
          <h2>What changed</h2><p>Share of responses that raised each concern</p>
          {movers.length && previous ? <table className={styles.table}>
            <thead><tr><th>Concern theme</th><th>Prior {scope.days} days</th><th>Last {scope.days} days</th></tr></thead>
            <tbody>{movers.map(topic => <tr key={topic.key}>
              <th><EvidenceLink scope={scope} query={{ theme: topic.key, polarity: 'concern' }}>{topic.name}</EvidenceLink><small>{topic.change > 0 ? 'Largest increase' : 'Largest decrease'}</small></th>
              <td>{percent(share(topic.prior, previous))}<small>{topic.prior} of {previous}</small></td>
              <td>{percent(share(topic.concern, total))}<small>{topic.concern} of {total}</small></td>
            </tr>)}</tbody></table> : <Empty>{previous ? 'No change in concern share.' : 'Comparison will appear once the prior period has feedback.'}</Empty>}
        </div>
      </Card>
      <div className={styles.stack}>
        <Card title="What customers mention" description="Most-mentioned topics in written feedback">
          {topics.some(t => t.praise || t.concern) ? <>
            <table className={styles.table}>
              <thead><tr><th>Topic</th><th>Praise</th><th>Concerns</th></tr></thead>
              <tbody>{topics.filter(t => t.praise || t.concern).slice(0, 4).map(t => <tr key={t.key}><th>
                <Link href={'/dashboard/themes?' + new URLSearchParams({ location: scope.location?.id ?? 'all', start: scope.start, end: scope.end, theme: t.key })}>{t.name}</Link>
              </th>
                <td>{t.praise}<meter aria-label={t.name + ' praise'} max={maximum} value={t.praise} /></td>
                <td>{t.concern}<meter aria-label={t.name + ' concerns'} max={maximum} value={t.concern} /></td></tr>)}</tbody>
            </table><p className={styles.note}>A response can mention more than one topic.</p>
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
          {!scope.locations.length && <Link className={styles.button} href="/dashboard/tap">Create a location and set up Tap</Link>}
        </Card>
      </div>
    </div>
    {!!scope.locations.length && <div className={styles.legacyLinks}>
      <Link href="/dashboard?legacy=1">Playbook activity and location setup</Link>
      <Link href="/dashboard/reviews">Google review center</Link>
    </div>}
  </div>
}
