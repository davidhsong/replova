import { dayMs, workspaceThemeTimelines, type WorkspaceScope, type Topic } from '@/lib/workspaceFeedback'
import { Empty } from './ViewParts'
import { chartPeriods } from './Charts'
import { CollapsibleChart, TrendChart } from './TrendChart'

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
    return { id: topic.key, name: topic.name, values }
  })

  return <CollapsibleChart title="Theme mentions over time"
    description={interval === 1 ? 'Responses per theme each day' : `Responses per theme every ${interval} days`}>
    {series.length ? <TrendChart columns={columns} series={series} label="Theme mentions over time" />
      : <Empty>No analyzed themes in the selected period.</Empty>}
  </CollapsibleChart>
}
