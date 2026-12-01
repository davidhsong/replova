import { FeedbackDashboard } from './FeedbackDashboard'
import { Chart } from '@/components/dashboard/workspace/Charts'
import { PublicDemoChat } from './PublicDemoChat'

const responses = [6,8,5,9,11,8,7]

export function LiveDashboardDemo() {
  return <FeedbackDashboard overview={<>
    <h2>Customer feedback</h2>
    <strong>{responses.reduce((total,day)=>total+day,0)}</strong><p>Sample responses this week</p>
    <Chart label="Sample daily feedback" columns={['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
      .map((label,index)=>({label,values:[responses[index]]}))} />
  </>} highlights={<>
    <h2>From feedback to action</h2>
    <article><h3>Collect feedback</h3><p>Customers tap a Dot or Tap to share private feedback by location.</p></article>
    <article><h3>Find recurring themes</h3><p>See what customers praise and what they keep asking you to improve.</p></article>
    <article><h3>Track a fix</h3><p>Turn a recurring issue into a Playbook action and follow the results.</p></article>
    <PublicDemoChat />
  </>} />
}
