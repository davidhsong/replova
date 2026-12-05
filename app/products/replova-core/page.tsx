import Link from 'next/link'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import { ConnectedContext } from '@/components/marketing/ConnectedContext'
import { DemoCta } from '@/components/marketing/IndustryBooking'
import { LiveDashboardDemo } from '@/components/marketing/LiveDashboardDemo'
import { MarketingPage, PageHero } from '@/components/marketing/MarketingPage'
import { NavItemIcon, type NavIconName } from '@/components/marketing/NavItemIcon'
import { VisitWorkflow } from '@/components/marketing/VisitWorkflow'
import styles from '@/components/marketing/ProductDirection.module.css'
import { coreProduct } from '@/lib/marketingNavigation'
import { createPageMetadata } from '@/lib/seo'

export const metadata = createPageMetadata({
  tabTitle: 'Core',
  title: 'Core for customer feedback, business context and workflows',
  description: 'Find recurring issues in anonymous first-party feedback and track fixes in Playbooks. AI investigations using connected business context and authorized workflows are planned.',
  path: coreProduct[2],
})

const capabilities = [
  ['Feedback intelligence', 'Available', 'Group anonymous feedback by location and theme. See the comments behind a recurring issue.', 'reply'],
  ['Business context', 'Planned', 'Bring in relevant schedules, policies, procedures, team roles and records of past fixes.', 'document'],
  ['Connectors', 'Planned', 'Retrieve authorized information and perform permitted actions in the tools your business uses.', 'core'],
  ['AI investigations', 'Planned', 'Have AI agents look into recurring issues and flag possible causes supported by the evidence.', 'research'],
  ['Autonomous workflows', 'Planned', 'Run specific corrective actions within permissions and limits your business sets.', 'play'],
  ['Business playbooks', 'Available + planned', 'Save issue evidence and track fixes today. Generating and refining procedures with connected context is planned.', 'guide'],
  ['Guardrails', 'Available + planned', 'Set authorization and spending limits for supported Playbook actions in the provider pilot. Broader controls for connected tools are planned.', 'controls'],
  ['Continuous improvement', 'Available', 'Compare later feedback with the original issue and verify whether a fix helped.', 'trend'],
] as const satisfies ReadonlyArray<readonly [string, string, string, NavIconName]>

const actionRules = [
  ['Automatic investigations', 'AI agents can review relevant sources you authorize and surface evidence for possible causes.'],
  ['Actions requiring approval', 'An allowed action that needs sign-off waits for an authorized person to review it. Anything outside your permissions is blocked.'],
  ['Pre-authorized actions', 'Your business can permit specific actions in advance and set limits on what can run. Staffing, spending, employment and policy decisions stay with your business.'],
] as const

export default function ReplovaCorePage() {
  return <MarketingPage>
    <div className={styles.corePage}>
      <PageHero title="Understand what happened." accent="Do something about it."
        lead={<>
          Replova Core surfaces recurring issues in customer feedback and helps you track fixes in Playbooks.
          <span>We’re building connections to the tools you already use so AI agents can investigate, generate playbooks and act within your guardrails.</span>
        </>}
        media={<LiveDashboardDemo />}>
        <DemoCta />
        <Link className="editorial-link" href="#how-core-works">Explore how it works</Link>
      </PageHero>

      <section className={styles.section} aria-labelledby="how-core-works">
        <div className={styles.intro}>
          <EditorialTitle id="how-core-works" lead="From a phone tap" accent="to a verified fix." />
          <p>See how we’re building on feedback analysis and Playbooks with connected context and permissioned actions.</p>
        </div>
        <VisitWorkflow core />
      </section>

      <section className={styles.section} aria-labelledby="core-capabilities">
        <div className={styles.intro}>
          <EditorialTitle id="core-capabilities" lead="What’s available today." accent="What we’re building." />
        </div>
        <ul className={styles.capabilities} role="list">
          {capabilities.map(([name, status, description, icon]) => <li key={name}>
            <NavItemIcon name={icon} className={styles.capabilityIcon} />
            <div><h3>{name}</h3><small>{status}</small><p>{description}</p></div>
          </li>)}
        </ul>
      </section>

      <ConnectedContext />

      <section className={styles.section} aria-labelledby="core-guardrails">
        <div className={styles.intro}>
          <EditorialTitle id="core-guardrails" lead="Your business" accent="stays in control." />
          <p>These rules describe how planned cross-tool workflows will handle permissions and approvals.</p>
        </div>
        <dl className={styles.guardrails}>
          {actionRules.map(([label, detail]) => <div key={label}><dt>{label}</dt><dd>{detail}</dd></div>)}
        </dl>
      </section>

      <section className="home-close" aria-labelledby="core-demo-cta">
        <div className="editorial-wrap section-pair">
          <EditorialTitle id="core-demo-cta" lead="Fix issues early." accent="Earn repeat business." />
          <div><p>See how Replova can help your business identify issues, understand what’s happening and take the next step.</p><DemoCta /></div>
        </div>
      </section>
    </div>
  </MarketingPage>
}
