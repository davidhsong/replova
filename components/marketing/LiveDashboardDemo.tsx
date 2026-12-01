import { FeedbackDashboard } from './FeedbackDashboard'
import { Card, ScopeBar, styles } from '@/components/dashboard/workspace/ViewParts'
import { OverviewView } from '@/components/dashboard/workspace/WorkspaceOverview'
import { Chart, Legend, dayColumns } from '@/components/dashboard/workspace/Charts'
import { FeedbackAccordion } from '@/components/dashboard/workspace/FeedbackAccordion'
import { DashboardPanelLink } from '@/components/dashboard/shell/DashboardNavigation'

const start = '2026-11-24'
const end = '2026-11-30'
const scope = { start, end, days:7, location:undefined, locations:[], q:{}, query:{location:'all',range:'7',start,end} }
const sampleDays = [
  [19,4,4], [23,3,7], [14,4,5], [18,2,3], [26,2,6], [17,5,3], [22,3,4],
  [22,4,5], [26,3,5], [21,3,6], [19,3,5], [25,3,7], [28,4,4], [27,3,3],
].map(([high,mid,low], index) => ({
  day:new Date(Date.UTC(2026,10,17 + index)).toISOString().slice(0,10), high, mid, low,
  n:high + mid + low, points:high * 5 + mid * 3 + low * 2,
}))
const topics = [
  { key:'pickup-waits', name:'Pickup waits', praise:8, concern:24, prior:16 },
  { key:'staff-helpfulness', name:'Staff helpfulness', praise:33, concern:7, prior:10 },
  { key:'wayfinding', name:'Wayfinding', praise:10, concern:8, prior:11 },
  { key:'ease-of-use', name:'Ease of use', praise:18, concern:5, prior:8 },
]
const responses = [
  { id:'demo-1', rating:2, comment:'The pickup area was easy to find, but nobody could tell me how long the wait would be.', theme:'Pickup waits', device:'Tap A', placement:'Pickup counter', day:'Nov 30' },
  { id:'demo-2', rating:5, comment:'A team member spotted that I needed help and pointed me in the right direction.', theme:'Staff helpfulness', device:'Dot A', placement:'Entrance', day:'Nov 29' },
  { id:'demo-3', rating:4, comment:'The signs made it clear which counter to use.', theme:'Wayfinding', device:'Dot B', placement:'Main counter', day:'Nov 29' },
]

function SampleView({ name, children }: { name:string; children:React.ReactNode }) {
  return <div className={styles.view} aria-label={name}>
    <div className={styles.filtersForm}><ScopeBar scope={scope} readOnly extra={<span>Sample data</span>} /></div>
    {children}
  </div>
}

export function LiveDashboardDemo() {
  const views = {
    '/dashboard': <OverviewView preview scope={scope} summary={{ days:sampleDays, topics, urgent:[] }} example={responses[0]} />,
    '/dashboard/feedback': <SampleView name="All Feedback">
      <div className={styles.inlineFilters}><div><h2>Customer feedback</h2><p>3 sample responses</p></div></div>
      <section className={styles.feedbackList} aria-label="Customer responses">
        <div className={styles.feedbackHead} aria-hidden="true"><span>Rating</span><span>Customer feedback</span><span>Source</span><span>Received</span></div>
        <FeedbackAccordion rows={responses.map(row => ({ id:row.id, summary:<>
          <strong className={styles.rating}>{'\u2605 ' + row.rating + ' / 5'}</strong>
          <span className={styles.comment}><span>{row.comment}</span><span className={styles.tags}><small>{row.theme}</small></span></span>
          <span><strong>{row.placement}</strong><small>{row.device}</small></span><span>{row.day}</span>
          <span className={styles.more} aria-hidden="true">{'\u203a'}</span>
        </>, detail:<div className={styles.responseDetail}><p>Analysis ready · To review</p></div> }))} />
      </section>
    </SampleView>,
    '/dashboard/themes': <SampleView name="Themes">
      <div className={styles.columns}><Card title="Recurring themes" description="What customers praised and raised concerns about">
        <Chart mode="themes" columns={topics.map(t => ({ label:t.name,values:[t.praise,t.concern] }))} label="Praise and concerns by theme" />
        <table className={styles.table}><thead><tr><th>Theme</th><th>Praise</th><th>Concerns</th></tr></thead><tbody>
          {topics.map(t => <tr key={t.key}><th>{t.name}</th><td>{t.praise}</td><td>{t.concern}</td></tr>)}</tbody></table>
      </Card><Card title="Pickup waits" description="24 responses raised this concern">
        <section className={styles.section}><h2>Supporting feedback</h2>
          <div className={styles.evidence}><DashboardPanelLink href="/dashboard/feedback"><span>{responses[0].comment}</span><small>Nov 30 · Tap A</small></DashboardPanelLink></div>
        </section>
        <section className={styles.section + ' ' + styles.relatedPlaybook}><h2>Related playbook</h2><p>Set clearer pickup expectations</p>
          <DashboardPanelLink className={styles.button + ' ' + styles.primary} href="/dashboard/playbooks">Open playbook</DashboardPanelLink>
        </section>
      </Card></div>
    </SampleView>,
    '/dashboard/playbooks': <SampleView name="Playbooks"><div className={styles.split}>
      <Card title="Playbook library" description="1 active · 1 suggested">
        <div className={styles.inset}><h3>Active</h3><p>Set clearer pickup expectations</p></div>
      </Card>
      <Card title="Set clearer pickup expectations" description="Share an estimated wait and check whether pickup concerns fall.">
        <section className={styles.section}><h2>Evidence</h2><p>24 responses mentioned the wait.</p>
          <DashboardPanelLink className={styles.textLink} href="/dashboard/feedback">Read supporting feedback</DashboardPanelLink></section>
        <section className={styles.section}><h2>Plan steps</h2><ol className={styles.inset}><li>Review the supporting responses</li><li>Assign an owner to share wait estimates</li><li>Review next week’s feedback</li></ol></section>
      </Card>
    </div></SampleView>,
    '/dashboard/devices': <SampleView name="Live Devices"><div className={styles.columns}>
      <Card title="Device feedback trend" description="Daily submissions · Top devices">
        <Chart mode="devices" columns={dayColumns(start,7,sampleDays)} series={[{ name:'Tap A',values:[8,12,11,10,13,17,15] },{ name:'Dot A',values:[6,9,8,7,10,10,12] }]} label="Daily device feedback" />
        <Legend mode="devices" labels={['Tap A','Dot A']} />
      </Card>
      <Card title="Device directory" description="3 devices across the demo workspace">
        <table className={styles.table}><thead><tr><th>Device / placement</th><th>Feedback</th><th>Last feedback</th></tr></thead><tbody>
          {[['Tap A','Pickup counter',86,'Nov 30'],['Dot A','Entrance',62,'Nov 29'],['Dot B','Main counter',41,'Nov 29']].map(([name,place,count,date]) =>
            <tr key={name}><th className={styles.deviceName}><DashboardPanelLink href="/dashboard/feedback">{name}</DashboardPanelLink><small>{place}</small></th><td>{count}</td><td>{date}</td></tr>)}
        </tbody></table>
      </Card>
    </div></SampleView>,
  }
  return <FeedbackDashboard views={views} />
}
