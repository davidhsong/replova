import { DashboardFilterLink } from '@/components/dashboard/shell/DashboardNavigation'
import { dashboardUrl, dayMs, workspaceThemeTimelines, type WorkspaceScope, type Topic } from '@/lib/workspaceFeedback'
import { Empty } from './ViewParts'
import { chartPeriods } from './Charts'
import { CollapsibleChart } from './TrendChart'
import { RankedTrends } from './RankedTrends'

export async function ThemeTimeline({ scope, topics }: { scope: WorkspaceScope; topics: Topic[] }) {
  const points = await workspaceThemeTimelines(scope, topics.map(topic => topic.key))
  const dates = scope.q.range === 'all' ? points.map(point => point.day).sort() : []
  const start = dates[0] ?? scope.start
  const end = dates.at(-1) ?? scope.end
  const { columns, index, interval } = chartPeriods(start, (Date.parse(end) - Date.parse(start)) / dayMs + 1)
  const byTheme = Map.groupBy(points, point => point.theme)
  const series = topics.filter(topic => byTheme.has(topic.key)).map(topic => {
    const values = columns.map(() => 0)
    for (const point of byTheme.get(topic.key) ?? []) {
      const bucket = index(point.day)
      if (bucket >= 0 && bucket < values.length) values[bucket] += Number(point.n)
    }
    const note = [topic.concern > 0 && `${topic.concern} ${topic.concern === 1 ? 'concern' : 'concerns'}`,
      topic.praise > 0 && `${topic.praise} praise`].filter(Boolean).join(' · ')
    return { id: topic.key, name: topic.name, values, note,
      link: <DashboardFilterLink href={dashboardUrl('/dashboard/themes', scope.query, {
        theme: topic.key, polarity: topic.concern ? 'concern' : 'praise',
      })}>{topic.name}</DashboardFilterLink>,
    }
  })

  return <CollapsibleChart title="Theme trends"
    description={series.length ? `Most mentioned first · ${interval === 1 ? 'Daily' : interval === 7 ? 'Weekly' : `${interval}-day`} counts` : undefined}>
    {series.length ? <RankedTrends columns={columns} series={series} kind="theme" />
      : <Empty>No analyzed themes in the selected period.</Empty>}
  </CollapsibleChart>
}
