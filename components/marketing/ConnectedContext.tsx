import Link from 'next/link'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { coreProduct } from '@/lib/marketingNavigation'
import { ArrowIcon } from '@/components/MarketingChrome'
import { NavItemIcon, type NavIconName } from './NavItemIcon'
import styles from './ProductDirection.module.css'

const categories = [
  ['team communication', 'Slack, Microsoft Teams', 'reply'],
  ['workforce management', 'Homebase, Rippling', 'team'],
  ['scheduling', 'shift coverage and calendars', 'calendar'],
  ['documents and business knowledge', 'Google Drive', 'document'],
  ['email', 'Gmail', 'mail'],
  ['pos and transaction systems', 'Square', 'terminal'],
  ['task management', 'task lists and assignments', 'tasks'],
] as const satisfies ReadonlyArray<readonly [string, string, NavIconName]>

export function ConnectedContext({ compact = false }: { compact?: boolean }) {
  return <section className={styles.section} aria-labelledby="connected-context">
    <div className={styles.intro}>
      <EditorialTitle id="connected-context" lead="Understand the business" accent="behind the feedback." />
      <p>{compact
        ? 'Customer feedback tells you what happened. Business context helps explain why. We’re building Core to connect the two.'
        : 'We’re building Core to use relevant information from tools you already rely on. Your business decides what Core can access and what it can do.'}</p>
      {compact && <Link className={styles.textLink} href={coreProduct[2] + '#connected-context'}>explore business context <ArrowIcon diagonal /></Link>}
    </div>
    <div className={styles.contextMap}>
      <div className={styles.contextInputs}>
        <div className={styles.contextSource}>
          <NavItemIcon name="reply" className={styles.contextIcon} />
          <strong>anonymous first-party feedback</strong>
        </div>
        <div className={styles.contextSource}>
          <div className={styles.contextLabel}><NavItemIcon name="controls" className={styles.contextIcon} /><strong>authorized business context</strong></div>
          {compact
            ? <p>schedules, policies, team communications and operating procedures</p>
            : <ul role="list">
                {categories.map(([label, example, icon]) => <li key={label}>
                  <NavItemIcon name={icon} className={styles.contextIcon} />
                  <span>{label}<small>{example}</small></span>
                </li>)}
              </ul>}
          {!compact && <p className={styles.contextNote}>illustrative applications and data sources</p>}
        </div>
      </div>
      <div className={styles.contextArrow} aria-hidden="true"><ArrowIcon /></div>
      <div className={styles.contextDestination}>
        <NavItemIcon name="core" className={styles.contextIcon} />
        <strong>replova core</strong>
        <p>ai agents investigate the issue and identify the next action allowed by your guardrails.</p>
      </div>
    </div>
  </section>
}
