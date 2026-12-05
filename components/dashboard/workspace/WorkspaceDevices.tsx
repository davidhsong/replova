import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { DashboardFilterLink } from '@/components/dashboard/shell/DashboardNavigation'
import { checked, pilotContext } from '@/lib/pilot/access'
import type { Query } from '@/lib/pilot/feedback'
import { dashboardUrl, dateLabel, dateSpan, dayMs, shiftDay, workspaceScope, workspaceSummary } from '@/lib/workspaceFeedback'
import { chartPeriods } from './Charts'
import { DeviceFeedbackBars } from './DeviceFeedbackBars'
import { DeviceEdit } from './DeviceEdit'
import { DeviceEstimateDetails, type DeviceEstimate } from './DeviceEstimates'
import { DeviceSetup } from './DeviceSetup'
import { CollapsibleChart } from './TrendChart'
import { RankedTrends } from './RankedTrends'
import { Card, Empty, EvidenceLink, ScopeBar, Select, ViewFilters, styles } from './ViewParts'

const path = '/dashboard/devices'
const perPage = 5

export async function WorkspaceDevices({ query: filters }: { query: Query }) {
  const ctx = await pilotContext()
  const initial = await workspaceScope(filters, ctx, true)
  const estimates = initial.ids.length ? (checked(await initial.admin.rpc('dashboard_device_estimates', {
    p_locations: initial.ids,
  })) ?? []) as DeviceEstimate[] : []
  const query = estimates.length && !filters.range && !filters.start && !filters.end ? { ...filters, range: 'all' } : filters
  const scope = query === filters ? initial : await workspaceScope(query, ctx, true)
  const model = await workspaceSummary({ ...scope, q: { ...scope.q, source: undefined, type: undefined, activity: undefined } }, true)
  const selected = estimates.filter(row => row.review_date >= scope.start && row.review_date <= scope.end)
  const estimatesByDevice = Map.groupBy(selected, row => row.device_id)
  const directory = model.devices.map(device => {
    const demo = estimatesByDevice.get(device.id) ?? []
    const liveDay = device.last_at ? new Intl.DateTimeFormat('sv-SE', { timeZone: device.zone }).format(new Date(device.last_at)) : ''
    const demoDay = demo.reduce((latest, row) => row.review_date > latest ? row.review_date : latest, '')
    return { device, demo, count: device.n + demo.length, liveDay, lastDay: demoDay > liveDay ? demoDay : liveDay }
  })
  const options = directory.filter(({ device }) => !query.type || device.type === query.type)
  const matching = options.filter(({ device, count }) => (!query.source || query.source === device.id) &&
    (query.activity === 'active' ? count > 0 : query.activity === 'quiet' ? count === 0 : true))
  const label = (device: typeof model.devices[number]) => device.name || device.placement || 'Feedback device'
  const byFeedback = [...matching].sort((a, b) => b.count - a.count || label(a.device).localeCompare(label(b.device)))
  const sorted = [...byFeedback]
  if (query.sort === 'name') sorted.sort((a, b) => label(a.device).localeCompare(label(b.device)))
  if (query.sort === 'recent') sorted.sort((a, b) => b.lastDay.localeCompare(a.lastDay))
  if (query.sort === 'quiet') sorted.sort((a, b) => a.count - b.count)
  const page = Math.max(0, Math.min(Math.ceil(sorted.length / perPage) - 1, Number.parseInt(query.page ?? '') || 0))

  const deviceIds = new Set(matching.map(row => row.device.id))
  const points = [
    ...model.series.filter(row => deviceIds.has(row.placard_id) && row.day >= scope.start && row.day <= scope.end),
    ...selected.filter(row => deviceIds.has(row.device_id)).map(row => ({ placard_id: row.device_id, day: row.review_date, n: 1 })),
  ]
  const dataDates = points.map(point => point.day).sort()
  const start = query.range === 'all' && dataDates.length ? dataDates[0] : scope.start
  const end = query.range === 'all' && dataDates.length ? dataDates[dataDates.length - 1] : scope.end
  const { columns, index, interval } = chartPeriods(start, (Date.parse(end) - Date.parse(start)) / dayMs + 1)
  const pointsByDevice = Map.groupBy(points, point => point.placard_id)
  const series = byFeedback.map(({ device }) => {
    const values = columns.map(() => 0)
    for (const point of pointsByDevice.get(device.id) ?? []) values[index(point.day)] += Number(point.n)
    const repeated = byFeedback.some(row => row.device.id !== device.id && label(row.device) === label(device))
    return { id: device.id, name: repeated ? `${label(device)} · ${device.placement || device.location}` : label(device), values }
  })
  const total = matching.reduce((n, row) => n + row.count, 0)
  const quiet = byFeedback.filter(row => row.count === 0)
  const quietIndex = Math.max(0, Math.min(quiet.length - 1, Number.parseInt(query.quiet ?? '') || 0))
  const spotlight = quiet[quietIndex]?.device
  const types = [...Map.groupBy(matching, ({ device }) => device.type ?? 'Unspecified')]

  return <div className={styles.view} data-view="devices">
    <EditorialTitle level={1} lead="Live" accent="devices" />
    <ViewFilters path={path} scope={scope}><ScopeBar scope={scope} action={<DeviceSetup launch={query.setup} />}>
      <Select name="type" label="Device type" value={query.type} options={[[ '', 'All types'], ['Tap','Replova Tap'], ['Dot','Replova Dot']]} />
      <Select name="source" label="Device" value={query.source} options={[
        ['', 'All devices'], ...options.map(({ device }) => [device.id, label(device)] as [string, string]),
      ]} />
      <Select name="activity" label="Activity" value={query.activity} options={[[ '', 'All activity'], ['active','With feedback'], ['quiet','No feedback']]} />
      {query.sort && <input type="hidden" name="sort" value={query.sort} />}
    </ScopeBar></ViewFilters>
    <DeviceFeedbackBars
      period={scope.q.range === 'all' ? 'All time' : dateSpan(scope.start, scope.end)}
      rows={byFeedback.map(({ device, demo }) => ({
        id: device.id,
        name: label(device),
        location: device.location,
        count: device.n,
        estimate: demo.length,
        href: dashboardUrl('/dashboard/feedback', scope.query, {
          location: device.location_id, source: device.id, range: 'custom', start: scope.start, end: scope.end,
        }),
      }))}
    />
    <div className={styles.deviceWorkspace}>
      <div className={styles.trendRail}>
        <Card title="Device directory" loading="device-directory" description={`${matching.length} ${matching.length === 1 ? 'device' : 'devices'} · ${scope.location?.name ?? 'All locations'}`}
          controls={<ViewFilters path={path} scope={scope} card="device-directory">
            {Object.entries(query).filter(([key, value]) => value && !['product','sort','page','setup'].includes(key)).map(([key,value]) =>
              <input key={key} type="hidden" name={key} value={value} />)}
            <Select name="sort" label="Sort devices" value={query.sort} options={[[ '', 'Most feedback'], ['recent','Most recent'], ['name','Device name'], ['quiet','Least feedback']]} />
          </ViewFilters>}>
          {matching.length ? <div className={styles.directory}>
            <table className={styles.table}><thead><tr><th>Device / placement</th><th>Feedback</th><th>Last feedback</th><th scope="col"><span className={styles.srOnly}>Device actions</span></th></tr></thead>
              <tbody>{sorted.slice(page * perPage, (page + 1) * perPage).map(({ device, demo, count, liveDay, lastDay }) => <tr key={device.id}>
                <th className={styles.deviceName}><EvidenceLink scope={scope} query={{ location:device.location_id, source:device.id }}>{label(device)}</EvidenceLink>
                  <small>{[device.placement,device.location].filter(Boolean).join(' · ')}</small></th>
                <td>{demo.length > 0 && <DeviceEstimateDetails estimates={demo} />}{(device.n > 0 || count === 0) &&
                  <span>{device.n} {device.n === 1 ? 'response' : 'responses'}</span>}</td>
                <td>{lastDay ? dateLabel(lastDay + 'T00:00:00Z') : '—'}{device.last_at && lastDay === liveDay &&
                  <small>{new Intl.DateTimeFormat('en-US',{timeZone:device.zone,timeStyle:'short'}).format(new Date(device.last_at))}</small>}</td>
                <td><DeviceEdit key={JSON.stringify(device)} device={device} locations={scope.locations.map(({ id,name }) => ({ id,name }))} /></td>
              </tr>)}</tbody></table>
            <footer className={styles.pager}><span>{page * perPage + 1}–{Math.min((page + 1) * perPage, matching.length)} of {matching.length} devices</span><div>
              {page > 0 && <DashboardFilterLink card="device-directory" className={styles.button} aria-label="Previous device page" href={dashboardUrl(path, query, { page:String(page - 1) })}>‹</DashboardFilterLink>}
              {(page + 1) * perPage < matching.length && <DashboardFilterLink card="device-directory" className={styles.button} aria-label="Next device page" href={dashboardUrl(path, query, { page:String(page + 1) })}>›</DashboardFilterLink>}
            </div></footer>
          </div> : <Empty>No active devices match these filters.</Empty>}
        </Card>
        {!estimates.length && <Card title="Placements to check" loading="quiet-devices" description="Devices with no feedback in the selected period">
          {spotlight ? <div className={styles.inset}>
            <div className={styles.pager}><strong>{spotlight.placement || label(spotlight)}</strong><div>
              {quietIndex > 0 && <DashboardFilterLink card="quiet-devices" className={styles.button} aria-label="Previous quiet device" href={dashboardUrl(path, query, { quiet:String(quietIndex - 1) })}>‹</DashboardFilterLink>}
              {quietIndex + 1 < quiet.length && <DashboardFilterLink card="quiet-devices" className={styles.button} aria-label="Next quiet device" href={dashboardUrl(path, query, { quiet:String(quietIndex + 1) })}>›</DashboardFilterLink>}
            </div></div>
            <p>{[spotlight.name,spotlight.location].filter(Boolean).join(' · ')}</p>
            <div className={styles.section}><p>Last feedback {spotlight.last_at ? dateLabel(spotlight.last_at,spotlight.zone) : 'No feedback recorded'}</p>
              <p>Prior period {spotlight.prior} submissions</p></div>
            <p className={styles.note}>Check that the feedback form opens at this placement.</p>
            <EvidenceLink scope={scope} query={{ location:spotlight.location_id, source:spotlight.id, range:'custom', start:shiftDay(scope.end,-29) }}>View 30-day history</EvidenceLink>
          </div> : <Empty>{matching.length ? 'Every device received feedback in this period.' : 'Add a Tap or Dot to start tracking placement activity.'}</Empty>}
        </Card>}
      </div>
      <div className={styles.trendRail}>
        <CollapsibleChart title="Feedback trends by device"
          description={`${total} ${total === 1 ? 'response' : 'responses'} · ${interval === 1 ? 'Daily' : interval === 7 ? 'Weekly' : `${interval}-day`} counts${matching.some(row => row.demo.length > 0) ? ' · Includes demo feedback' : ''}`}>
          {series.length ? <RankedTrends columns={columns} series={series} kind="device" />
            : <Empty>No device feedback in this period.</Empty>}
        </CollapsibleChart>
        {!estimates.length && types.length > 0 && <Card title="Feedback by device type" description="Submissions in the selected period">
          <table className={styles.table}><thead><tr><th>Device type</th><th>Devices</th><th>Feedback</th><th>Per device</th></tr></thead>
            <tbody>{types.map(([type, rows]) => {
              const count = rows.reduce((n, row) => n + row.count, 0)
              return <tr key={type}><th>{type === 'Unspecified' ? type : 'Replova ' + type}</th>
                <td>{rows.length}</td><td>{count}</td><td>{(count / rows.length).toFixed(1)}</td></tr>
            })}</tbody>
          </table>
        </Card>}
      </div>
    </div>
  </div>
}
