import { IconArrowUp, IconBook, IconMessage, IconSearch } from '@/components/icons'
import styles from './VisitWorkflow.module.css'

const steps = [
  { title:'Collect feedback', text:'A tap on Replova Dot or Tap opens a private form. Capture problems while you still have a chance to fix them.', result:'Catch lost-sale risks earlier', Icon:IconMessage },
  { title:'Find what repeats', text:'Group feedback by theme and location. See which problems affect the most customers.', result:'Prioritize fixes that matter', Icon:IconSearch },
  { title:'Fix and measure', text:'Assign the fix in Playbooks and compare feedback before and after the change.', result:'Improve the experience customers return for', Icon:IconBook },
]

export function VisitWorkflow() {
  return <ol className={styles.flow} aria-label="How Replova helps grow repeat business">
    {steps.map(({ title,text,result,Icon }) => <li key={title}>
      <span className={styles.icon}><Icon s={21} /></span>
      <h3>{title}</h3>
      <p>{text}</p>
      <div className={styles.result}><IconArrowUp s={14} />{result}</div>
    </li>)}
  </ol>
}
