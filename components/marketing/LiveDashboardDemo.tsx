import { DashboardNavigation } from '@/components/dashboard/shell/DashboardNavigation'
import { Chart, Legend } from '@/components/dashboard/workspace/Charts'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import { FeedbackDashboard } from './FeedbackDashboard'
import { PublicDemoChat } from './PublicDemoChat'
import styles from './FeedbackDashboard.module.css'

const columns = [
  ['Mon', [12,3,1]], ['Tue', [9,2,2]], ['Wed', [15,3,2]], ['Thu', [10,4,2]],
  ['Fri', [16,2,1]], ['Sat', [13,3,1]], ['Sun', [10,3,2]],
] as [string, number[]][]
const total = columns.reduce((count, [,ratings]) => count + ratings.reduce((a,b) => a+b,0),0)

export function LiveDashboardDemo() {
  return <FeedbackDashboard sidebar={<>
    <div className={styles.brand}><ReplovaLogo variant="primary" surface="light" height={22} decorative /></div>
    <DashboardNavigation variant="side" overviewOnly />
    <div className={styles.account}><strong>Sample workspace</strong><small>Example data</small></div>
  </>} overview={<>
    <header className={styles.breadcrumb}><strong>Overview</strong><span>›</span> All locations</header>
    <div className={styles.content}>
      <div className={styles.title}><h2>Overview</h2><span>Past 7 days</span></div>
      <div className={styles.cards}>
        <section className={styles.trend}>
          <h3>Customer feedback</h3>
          <p>Sample responses this week</p>
          <strong className={styles.total}>{total}</strong>
          <Chart label="Sample daily feedback" columns={columns.map(([label,values])=>({label,values}))} />
          <Legend labels={['4–5 stars','3 stars','1–2 stars']} />
        </section>
        <section className={styles.topics}>
          <h3>Top themes</h3><p>What customers mentioned</p>
          <ul>
            <li><span>Quality</span><strong>24</strong></li>
            <li><span>Communication</span><strong>17</strong></li>
            <li><span>Wait times</span><strong>11</strong></li>
          </ul>
        </section>
      </div>
      <section className={styles.playbooks}>
        <h3>Active Playbooks</h3>
        <div><strong>Make wait times clearer</strong><span>In progress</span></div>
        <div><strong>Improve follow-up after feedback</strong><span>Assigned</span></div>
      </section>
    </div>
  </>} assistant={<PublicDemoChat />} />
}
