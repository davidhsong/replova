import Link from 'next/link'
import { HeadingText } from '@/components/HeadingText'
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
  ['feedback intelligence', 'available', 'group anonymous feedback by location and theme. see the comments behind a recurring issue.', 'reply'],
  ['business context', 'planned', 'bring in relevant schedules, policies, procedures, team roles and records of past fixes.', 'document'],
  ['connectors', 'planned', 'retrieve authorized information and perform permitted actions in the tools your business uses.', 'core'],
  ['ai investigations', 'planned', 'have ai agents look into recurring issues and flag possible causes supported by the evidence.', 'research'],
  ['autonomous workflows', 'planned', 'run specific corrective actions within permissions and limits your business sets.', 'play'],
  ['business playbooks', 'available + planned', 'save issue evidence and track fixes today. generating and refining procedures with connected context is planned.', 'guide'],
  ['guardrails', 'available + planned', 'set authorization and spending limits for supported playbook actions in the provider pilot. broader controls for connected tools are planned.', 'controls'],
  ['continuous improvement', 'available', 'compare later feedback with the original issue and verify whether a fix helped.', 'trend'],
] as const satisfies ReadonlyArray<readonly [string, string, string, NavIconName]>

const actionRules = [
  ['automatic investigations', 'ai agents can review relevant sources you authorize and surface evidence for possible causes.'],
  ['actions requiring approval', 'an allowed action that needs sign-off waits for an authorized person to review it. anything outside your permissions is blocked.'],
  ['pre-authorized actions', 'your business can permit specific actions in advance and set limits on what can run. staffing, spending, employment and policy decisions stay with your business.'],
] as const

export default function ReplovaCorePage() {
  return <MarketingPage>
    <div className={styles.corePage}>
      <PageHero label="replova core"
        title={<span className="heading-text heading-long">understand what happened. <span className="heading-accent">do something about it.</span></span>}
        lead={<>
          <span>replova core uses ai agents to turn anonymous first-party feedback into autonomous workflows rooted in business context.</span>
          <span className={styles.heroSupport}>today core surfaces recurring issues and helps you track fixes in playbooks. we’re building connections to the tools you already use so agents can investigate, generate playbooks and act within your guardrails.</span>
        </>}
        media={<LiveDashboardDemo />}>
        <DemoCta />
        <Link className={styles.textLink} href="#how-core-works">explore how it works</Link>
      </PageHero>

      <section className={styles.section} aria-labelledby="how-core-works">
        <div className={styles.intro}>
          <p className={styles.kicker}>planned workflow</p>
          <h2 id="how-core-works"><HeadingText display accent="to a verified fix">from a phone tap</HeadingText></h2>
          <p>see how we’re building on feedback analysis and playbooks with connected context and permissioned actions.</p>
        </div>
        <VisitWorkflow core />
      </section>

      <section className={styles.section} aria-labelledby="core-capabilities">
        <div className={styles.intro}>
          <p className={styles.kicker}>core capabilities</p>
          <h2 id="core-capabilities"><HeadingText display accent="what we’re building">what’s available today.</HeadingText></h2>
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
          <p className={styles.kicker}>guardrails for connected workflows</p>
          <h2 id="core-guardrails"><HeadingText display accent="stays in control">your business</HeadingText></h2>
          <p>these rules describe how planned cross-tool workflows will handle permissions and approvals.</p>
        </div>
        <dl className={styles.guardrails}>
          {actionRules.map(([label, detail]) => <div key={label}><dt>{label}</dt><dd>{detail}</dd></div>)}
        </dl>
      </section>

      <section className={styles.closing} aria-labelledby="core-demo-cta">
        <h2 id="core-demo-cta" className="heading-text heading-long">fix issues early. <span className="heading-accent">earn repeat business.</span></h2>
        <p>see how replova can help your business identify issues, understand what’s happening and take the next step.</p>
        <DemoCta />
      </section>
    </div>
  </MarketingPage>
}
