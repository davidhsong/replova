import { DashboardFilterLink } from '@/components/dashboard/shell/DashboardNavigation'
import { DeviceEdit } from './DeviceEdit'
import { DeviceSetup } from './DeviceSetup'
import { dashboardUrl, dateLabel, share, shiftDay, signed, workspaceScope, workspaceSummary, workspaceDevices } from '@/lib/workspaceFeedback'
import type { Query } from '@/lib/pilot/feedback'
import { Chart, chartPeriods, dayColumns, Legend } from './Charts'
import { Card, Empty, EvidenceLink, ScopeBar, Select, ViewFilters, styles } from './ViewParts'
import { DeviceDemoTrend, DeviceEstimateDetails, type DeviceEstimate } from './DeviceEstimates'
import { checked } from '@/lib/pilot/access'

const path = '/dashboard/devices'

export async function WorkspaceDevices({ query }: { query: Query }) {
  const scope = await workspaceScope(query)
  const [model, available, estimates] = await Promise.all([workspaceSummary(scope,true),
    query.source || query.type || query.activity ? workspaceDevices(scope) : null,
    scope.ids.length ? scope.admin.rpc('dashboard_device_estimates', { p_locations: scope.ids })
      .then(result => (checked(result) ?? []) as DeviceEstimate[]) : []])
  const options = available?.filter(d => !d.revoked_at).map(d => ({
    id:d.id, name:d.device_name, placement:d.placement,
  })) ?? model.devices
  const { devices, series } = model
  const total = devices.reduce((n, d) => n + d.n, 0)
  const prior = devices.reduce((n, d) => n + d.prior, 0)
  const active = devices.filter(d => d.n > 0)
  const best = active.slice(0, 4)
  const quiet = devices.filter(d => !d.n)
  const sorted = [...devices]
  if (query.sort === 'name') sorted.sort((a,b) => (a.name ?? '').localeCompare(b.name ?? ''))
  if (query.sort === 'recent') sorted.sort((a,b) => (b.last_at ?? '').localeCompare(a.last_at ?? ''))
  if (query.sort === 'quiet') sorted.sort((a,b) => a.n - b.n)
  const page = Math.max(0, Math.min(Math.ceil(sorted.length / 5) - 1, Number.parseInt(query.page ?? '') || 0))
  const quietIndex = Math.max(0, Math.min(quiet.length - 1, Number.parseInt(query.quiet ?? '') || 0))
  const spotlight = quiet[quietIndex]
  const longRange = scope.days > 90 ? chartPeriods(scope.start, scope.days) : null
  const columns = longRange?.columns ?? dayColumns(scope.start, scope.days, [])
  const points = new Map<string, number>()
  const ids = new Set(best.map(d => d.id))
  const deviceIds = new Set(devices.map(d => d.id))
  const estimatesByDevice = Map.groupBy(estimates, estimate => estimate.device_id)
  const showsEstimates = devices.some(device => estimatesByDevice.has(device.id))
  for (const { placard_id, day, n } of series) {
    if (!deviceIds.has(placard_id)) continue
    const bucket = longRange ? longRange.columns[longRange.index(day)]?.day : day
    if (!bucket) continue
    const key = (ids.has(placard_id) ? placard_id : '') + bucket
    points.set(key, (points.get(key) ?? 0) + n)
  }
  const chart = [...best.map(d => ({
    id:d.id, name:d.name || d.placement || 'Device', location:d.location,
    placement:d.placement ?? undefined, type:d.type ? 'Replova ' + d.type : undefined,
  })), ...(devices.length > best.length ? [{ id:'', name:`Other (${devices.length - best.length})`, type:'Combined devices' }] : [])]
    .map(({ id, ...device }) => ({ ...device, values:columns.map(c => points.get(id + c.day) ?? 0) }))
  const rows = ['Tap','Dot', ...devices.some(d => !d.type) ? ['Unspecified'] : []].map(type => ({
    type, count:devices.filter(d => (d.type ?? 'Unspecified') === type).length,
    feedback:devices.filter(d => (d.type ?? 'Unspecified') === type).reduce((n,d) => n + d.n,0),
  }))
  return <div className={styles.view} data-view="devices">
    <h1 className={styles.srOnly}>Live Devices</h1>
    <ViewFilters path={path} scope={scope}><ScopeBar scope={scope} action={<DeviceSetup launch={query.setup} />}>
      <Select name="type" label="Device type" value={query.type} options={[[ '', 'All types'], ['Tap','Replova Tap'], ['Dot','Replova Dot']]} />
      <Select name="source" label="Device" value={query.source} options={[
        ['', 'All devices'], ...options
          .map(d => [d.id, d.name || d.placement || 'Device'] as [string,string]),
      ]} />
      <Select name="activity" label="Activity" value={query.activity} options={[[ '', 'All activity'], ['active','With feedback'], ['quiet','No feedback']]} />
      {query.sort && <input type="hidden" name="sort" value={query.sort} />}
    </ScopeBar></ViewFilters>
    <DeviceDemoTrend estimates={estimates.filter(row => deviceIds.has(row.device_id))}
      start={query.range && query.range !== 'all' || query.start ? scope.start : undefined}
      end={query.range && query.range !== 'all' || query.end ? scope.end : undefined} />
    <div className={styles.columns}>
      <Card title="Live device feedback trend" description={`${longRange ? `Submissions per ${longRange.interval}-day interval` : 'Daily submissions'} · Top 4 devices and all others combined`}>
        <div className={styles.metrics}><div><strong>{total}</strong>{prior > 0 && <small>{signed(share(total - prior, prior))}%<br />vs. prior {scope.days} days</small>}<p>Submissions</p></div>
          <div><strong>{active.length} of {devices.length}</strong><p>Devices with NFC feedback</p></div></div>
        <Chart mode="devices" columns={columns} series={chart} label="Daily device feedback" />
        <Legend mode="devices" labels={chart.map(s => s.name)} />
        <section className={styles.section}><h2>Feedback by device type</h2><p>Share of submissions in this period</p>
          <div className={styles.breakdown}>{rows.filter(row=>row.count).map(row => <span key={row.type}>{row.type} {Math.round(share(row.feedback, total))}%</span>)}</div>
          {total > 0 && <div className={styles.shareBar} aria-hidden="true">{rows.map((row,i) => <span key={row.type} style={{ flexGrow:row.feedback, background:['#173752','#a9b8c5','#b98260'][i] }} />)}</div>}
          <table className={styles.table}><thead><tr><th>Device type</th><th>Devices</th><th>Feedback</th><th>Per device</th></tr></thead>
            <tbody>{rows.map(row => <tr key={row.type}><th>{row.type === 'Unspecified' ? row.type : 'Replova ' + row.type}</th>
              <td>{row.count}</td><td>{row.feedback}</td><td>{row.count ? (row.feedback / row.count).toFixed(1) : '—'}</td></tr>)}</tbody>
          </table><p className={styles.note}>Per device includes devices with zero submissions.</p>
        </section>
      </Card>
      <div className={styles.stack}>
        <Card title="Device directory" loading="device-directory" description={devices.length + ' devices across ' + (scope.location?.name ?? 'all locations')}
          controls={<ViewFilters path={path} scope={scope} card="device-directory">
            {Object.entries(query).filter(([key,value]) => !['product','sort','page','setup'].includes(key) && value).map(([key,value]) =>
              <input key={key} type="hidden" name={key} value={value} />)}
            <Select name="sort" label="Sort devices" value={query.sort} options={[[ '', 'Most feedback'], ['recent','Most recent'], ['name','Device name'], ['quiet','Least feedback']]} />
          </ViewFilters>}>
          {devices.length ? <div className={styles.directory}>
            {showsEstimates && <p className={styles.note}>Demo responses cover all dates. Live submissions follow the selected date range.</p>}
            <table className={styles.table}><thead><tr><th>Device / placement</th><th>Feedback</th><th>Last NFC feedback</th><th scope="col"><span className={styles.srOnly}>Device actions</span></th></tr></thead>
              <tbody>{sorted.slice(page * 5, page * 5 + 5).map(d => <tr key={d.id}>
                <th className={styles.deviceName}><EvidenceLink scope={scope} query={{ location:d.location_id, source:d.id,
                  ...(estimatesByDevice.has(d.id) && !query.range && !query.start && !query.end ? { range:'all' } : {}) }}>{d.name || d.placement || 'Feedback device'}</EvidenceLink>
                  <small>{[d.placement,d.location].filter(Boolean).join(' · ')}</small></th>
                <td><DeviceEstimateDetails estimates={estimatesByDevice.get(d.id) ?? []} /><span>{d.n} NFC</span></td><td>{d.last_at ? dateLabel(d.last_at,d.zone) : '—'}{d.last_at && <small>{new Intl.DateTimeFormat('en-US',{timeZone:d.zone,timeStyle:'short'}).format(new Date(d.last_at))}</small>}</td>
                <td><DeviceEdit key={JSON.stringify(d)} device={d} locations={scope.locations.map(({ id,name }) => ({ id,name }))} /></td>
              </tr>)}</tbody></table>
            <footer className={styles.pager}><span>{page*5+1}–{Math.min((page+1)*5,devices.length)} of {devices.length} devices</span><div>
              {page > 0 && <DashboardFilterLink card="device-directory" className={styles.button} aria-label="Previous device page" href={dashboardUrl(path,query,{ page:String(page-1) })}>‹</DashboardFilterLink>}
              {(page+1)*5 < devices.length && <DashboardFilterLink card="device-directory" className={styles.button} aria-label="Next device page" href={dashboardUrl(path,query,{ page:String(page+1) })}>›</DashboardFilterLink>}
            </div></footer>
          </div> : <Empty>No active devices match these filters.</Empty>}
        </Card>
        <Card title="Placements to check" loading="quiet-devices" description={`Devices with no feedback in the selected ${scope.days} days`}>
          {spotlight ? <div className={styles.inset}>
            <div className={styles.pager}><strong>{spotlight.placement || spotlight.name || 'Feedback device'}</strong><div>
              {quietIndex > 0 && <DashboardFilterLink card="quiet-devices" className={styles.button} aria-label="Previous quiet device" href={dashboardUrl(path,query,{ quiet:String(quietIndex-1) })}>‹</DashboardFilterLink>}
              {quietIndex+1 < quiet.length && <DashboardFilterLink card="quiet-devices" className={styles.button} aria-label="Next quiet device" href={dashboardUrl(path,query,{ quiet:String(quietIndex+1) })}>›</DashboardFilterLink>}
            </div></div>
            <p>{[spotlight.name,spotlight.location].filter(Boolean).join(' · ')}</p>
            <div className={styles.section}><p>Last feedback {spotlight.last_at ? dateLabel(spotlight.last_at,spotlight.zone) : 'No feedback recorded'}</p>
              <p>Prior period {spotlight.prior} submissions</p></div>
            <p className={styles.note}>Check that the feedback form opens at this placement.</p>
            <EvidenceLink scope={scope} query={{ location:spotlight.location_id, source:spotlight.id, start:shiftDay(scope.end,-29) }}>View 30-day history</EvidenceLink>
          </div> : <Empty>{devices.length ? 'Every device received feedback in this period.' : 'Add a Tap or Dot to start tracking placement activity.'}</Empty>}
        </Card>
      </div>
    </div>
  </div>
}
