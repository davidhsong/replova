import Link from 'next/link'
import { HeadingText } from '@/components/HeadingText'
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
      <p className={styles.kicker}>planned business context</p>
      <h2 id="connected-context"><HeadingText display accent="behind the feedback">understand the business</HeadingText></h2>
      <p>{compact
        ? 'customer feedback tells you what happened. business context helps explain why. we’re building core to connect the two.'
        : 'we’re building core to use relevant information from tools you already rely on. your business decides what core can access and what it can do.'}</p>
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
