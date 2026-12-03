import { workspaceThemeTimeline, type WorkspaceScope } from '@/lib/workspaceFeedback'
import { Card, Empty } from './ViewParts'
import { Chart, chartPeriods, Legend } from './Charts'

export async function ThemeTimeline({ scope, theme }: {
  scope: WorkspaceScope
  theme?: { key: string; name: string }
}) {
  const series = theme ? await workspaceThemeTimeline(scope, theme.key) : []
  const { columns, index, interval } = chartPeriods(scope.start, scope.days)
  const values = columns.map(() => 0)
  for (const point of series) {
    const bucket = index(point.day)
    if (bucket >= 0 && bucket < values.length) values[bucket] += Number(point.n)
  }
  return <Card title="Theme mentions over time"
    description={theme ? theme.name + ' · Responses mentioning this theme ' + (interval === 1 ? 'per day' : `per ${interval}-day interval`) : undefined}>
    {theme && series.length ? <>
      <Chart mode="devices" columns={columns} series={[{ name: theme.name, values }]} label={theme.name + ' mentions over time'} />
      <Legend mode="devices" labels={[theme.name]} />
    </> : <Empty>No mentions of this theme in the selected period.</Empty>}
  </Card>
}
