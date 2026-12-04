import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { DashboardFilterLink } from '@/components/dashboard/shell/DashboardNavigation'
import Link from 'next/link'
import { dashboardUrl, dateLabel, feedbackPage, feedbackScope, percent, share, workspaceSummary } from '@/lib/workspaceFeedback'
import type { Query } from '@/lib/pilot/feedback'
import { checked } from '@/lib/pilot/access'
import { ThemeTimeline } from './ThemeTimeline'
import { Card, Empty, EvidenceLink, ScopeBar, ViewFilters, styles } from './ViewParts'

const path = '/dashboard/themes'

export async function WorkspaceThemes({ query }: { query: Query }) {
  const scope = await feedbackScope(query)
  const summary = await workspaceSummary(scope)
  const topics = summary.topics.filter(t => t.praise || t.concern)
  const ranked = [...summary.topics].sort((a, b) => b.concern - a.concern)
  const concerns = ranked.filter(t => t.concern || t.prior)
  const selected = topics.find(t => t.key === query.theme) ?? ranked.find(t => t.concern) ?? topics[0]
  const polarity = query.polarity === 'praise' || (query.polarity !== 'concern' && selected?.concern === 0) ? 'praise' : 'concern'
  const total = summary.days.filter(d => d.day >= scope.start).reduce((a, b) => a + b.n, 0)
  const prior = summary.days.filter(d => d.day < scope.start).reduce((a, b) => a + b.n, 0)
  const [matches, playbooks] = selected ? await Promise.all([
    feedbackPage({ ...scope, q: { ...scope.q, theme: selected.key, polarity } }, 0, 3),
    scope.admin.from('issue_playbooks').select('id,theme,location_id')
      .in('location_id', scope.ids).eq('is_test', false).is('archived_at', null).eq('category_id', selected.key)
      .order('created_at', { ascending:false }).limit(5).then(checked),
  ]) : [null, []]
  const related = (playbooks ?? []).find(p => p.location_id === matches?.rows[0]?.location_id) ?? playbooks?.[0]
  const target = related?.location_id ?? scope.location?.id ?? matches?.rows[0]?.location_id
  return <div className={styles.view} data-view="themes">
    <Link className={styles.textLink} href={dashboardUrl(path,scope.query)}>← Recurring issues</Link>
    <EditorialTitle level={1} lead="Feedback" accent="themes" />
    <ViewFilters path={path} scope={scope}>
      <input type="hidden" name="view" value="themes" />
      {query.theme && <input type="hidden" name="theme" value={query.theme} />}
      {query.polarity && <input type="hidden" name="polarity" value={query.polarity} />}
      <ScopeBar scope={scope} comparison="prior" />
    </ViewFilters>
    <div className={styles.trendColumns}>
      <div className={styles.trendRail}>
      <ThemeTimeline scope={scope} topics={topics} />
      <Card title="Concern breakdown" description={total + ' responses in the selected period'}>
        {concerns.length ? <details className={styles.concernBreakdown}>
            <summary>{scope.q.range === 'all' ? 'View share of responses' : 'Compare with the prior period'}</summary>
            <p className={styles.note}>A response can mention more than one theme.</p>
            <table className={styles.table}><thead><tr><th>Theme</th><th>This period</th>{scope.q.range !== 'all' && <th>Previous period</th>}</tr></thead>
              <tbody>{concerns.map(t => <tr key={t.key} className={t.key === selected?.key ? styles.selectedRow : undefined}>
                <th><DashboardFilterLink href={dashboardUrl(path, scope.query, { theme:t.key, polarity:'concern' })}>{t.name}</DashboardFilterLink></th>
                <td>{percent(share(t.concern, total))}</td>
                {scope.q.range !== 'all' && <td>{prior ? percent(share(t.prior, prior)) : 'No responses'}</td>}
              </tr>)}</tbody>
            </table>
          </details> : <Empty>{topics.length ? 'No concerns in the selected period.' : 'Analyzed themes will appear as customers leave written feedback.'}</Empty>}
      </Card>
      </div>
      <Card title={selected?.name ?? 'Supporting feedback'} description={selected ? (selected.praise + selected.concern) + ' responses mentioned this theme' : undefined}>
        {selected ? <>
          <div className={styles.segments}>{(['concern', 'praise'] as const).map(value => <DashboardFilterLink key={value}
            href={dashboardUrl(path, scope.query, { theme:selected.key, polarity:value })}
            aria-current={polarity === value ? 'true' : undefined}>{value === 'praise' ? 'Praise' : 'Concerns'} ({selected[value]})</DashboardFilterLink>)}</div>
          <section className={styles.section}><h2>Supporting feedback</h2><p>Select a comment to read the full response.</p>
            <div className={styles.evidence}>{matches?.rows.map(row => <Link key={row.id}
              href={dashboardUrl('/dashboard/feedback', scope.query, { start:scope.start, end:scope.end, theme:selected.key, polarity, entry:row.id })}>
              <span>“{row.comment || 'Rating only'}”</span><small>{row.original_review_date ?? dateLabel(row.created_at,row.zone)} · {row.source === 'yelp' ? 'Historical demo feedback' : row.device_name || row.placement || row.location} · {row.location} · {row.rating} stars</small>
            </Link>)}</div>
            {matches?.total ? <EvidenceLink scope={scope} query={{ theme:selected.key, polarity }}>View all {matches.total} responses</EvidenceLink>
              : <Empty>No {polarity === 'concern' ? 'concerns' : 'praise'} in this period.</Empty>}
          </section>
          <section className={styles.section + ' ' + styles.relatedPlaybook}><h2>Related playbook</h2><p>{related?.theme ?? `Review ${selected.name.toLowerCase()}`}</p>
            {target && <Link className={styles.button + ' ' + styles.primary}
              href={dashboardUrl('/dashboard/playbooks', scope.query, { start:scope.start, end:scope.end, location:target, theme:selected.key, polarity, plan:related?.id })}>Open playbook</Link>}
          </section>
        </> : <Empty>Select a theme to review its original responses.</Empty>}
      </Card>
    </div>
  </div>
}
