import { HeadingText } from '@/components/HeadingText'
import { cookies } from 'next/headers'
import { refundSections } from '@/components/RefundPolicySections'
import styles from './Billing.module.css'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { getSupabaseAdmin } from '@/lib/supabase'
import { PLAN_LIMITS } from '@/lib/planLimits'
import { IconCheck, IconX, IconExternal } from '@/components/icons'
import type { Plan } from '@/lib/planLimits'
import { getStripe, subscriptionGrantsAccess } from '@/lib/stripe'
import { getAccountForAuthUser } from '@/lib/accountAccess'

const PLAN_META: Record<Plan, {
  label: string
  price: number
  locations: number
  competitors: number
  tagline: string
}> = {
  starter: { label: 'Starter', price: 39,  locations: 1,  competitors: 3,  tagline: 'Single-location businesses' },
  growth:  { label: 'Growth',  price: 99,  locations: 5,  competitors: 5,  tagline: 'Growing multi-location teams' },
  agency:  { label: 'Agency',  price: 199, locations: 15, competitors: 10, tagline: 'Groups and agencies' },
}

const PLAN_FEATURES: Record<Plan, { features: string[]; missing: string[] }> = {
  starter: {
    features: [
      'AI reply drafts (3 variants)',
      'Urgent review alerts',
      'Weekly digest email',
      'Review request campaigns',
    ],
    missing: ['Reputation score', 'Sentiment analysis', 'Competitor tracking', 'Monthly PDF report', 'Custom reply persona'],
  },
  growth: {
    features: [
      'Everything in Starter, plus:',
      'Reputation score (composite)',
      'Sentiment analysis & trend',
      'Competitor tracking',
      'Monthly PDF report',
    ],
    missing: ['Custom reply persona', 'White-label PDF reports'],
  },
  agency: {
    features: [
      'Everything in Growth, plus:',
      'Custom reply persona',
      'White-label PDF reports',
      'Priority support',
    ],
    missing: [],
  },
}

const PLAN_ORDER: Plan[] = ['starter', 'growth', 'agency']

function UsageBar({ used, total, label }: { used: number; total: number | string; label: string }) {
  const totalNum = typeof total === 'number' ? total : Infinity
  const pct = typeof total === 'number' ? Math.min((used / total) * 100, 100) : 10
  const ratio = used / totalNum
  const color = ratio >= 1 ? 'var(--neg)' : ratio >= 0.8 ? 'var(--warn)' : 'var(--pos)'
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
        <span className="t-sm c-t2">{label}</span>
        <span className="tnum t-sm" style={{ fontWeight: 600 }}>
          {used} <span className="c-t3">/ {total}</span>
        </span>
      </div>
      <div style={{ height: 5, background: 'var(--surface-2)', borderRadius: 3, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 3, transition: 'width 0.3s' }} />
      </div>
    </div>
  )
}

export default async function BillingPage() {
  const cookieStore = await cookies()
  const supabase = createClient(cookieStore)

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/signin')

  const admin = getSupabaseAdmin()

  const account = await getAccountForAuthUser(admin, user)
  if (!account) redirect('/onboard/workspace')

  const { data: restaurant } = await admin
    .from('restaurants')
    .select('id, name, active, created_at')
    .eq('owner_email', account.owner_email)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  const { data: workspace } = await admin
    .from('business_workspaces')
    .select('name')
    .eq('account_id', account.id)
    .eq('status', 'active')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (!workspace) redirect('/onboard/workspace')

  const { count: locationCount } = await admin
    .from('restaurants')
    .select('id', { count: 'exact', head: true })
    .eq('owner_email', account.owner_email)

  const { data: restaurantIds } = await admin
    .from('restaurants')
    .select('id')
    .eq('owner_email', account.owner_email)

  const ids = (restaurantIds ?? []).map(r => r.id)
  const { count: competitorCount } = ids.length > 0
    ? await admin
        .from('competitors')
        .select('id', { count: 'exact', head: true })
        .in('restaurant_id', ids)
        .eq('active', true)
    : { count: 0 }

  const plan = (account?.plan ?? 'starter') as Plan
  const meta = PLAN_META[plan]
  const limits = PLAN_LIMITS[plan]
  const hasStripe = !!account?.stripe_customer_id

  const trialStart = new Date(restaurant?.created_at ?? account.created_at)
  const trialEnd = new Date(trialStart)
  trialEnd.setDate(trialEnd.getDate() + 30)
  const now = new Date()
  const daysLeft = Math.max(0, Math.ceil((trialEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)))

  let renewalDate: Date | null = null
  let trialEndsViaStripe: Date | null = null
  let stripeTrialDaysLeft: number | null = null
  let inStripeTrialByDate = false
  let stripeAccessActive = false

  if (hasStripe) {
    try {
      const subs = await getStripe().subscriptions.list({
        customer: account!.stripe_customer_id!,
        status: 'all',
        limit: 1,
      })
      const sub = subs.data[0]
      if (sub) {
        stripeAccessActive = subscriptionGrantsAccess(sub.status)
        if (sub.status === 'trialing' && sub.trial_end) {
          trialEndsViaStripe = new Date(sub.trial_end * 1000)
          stripeTrialDaysLeft = Math.max(0, Math.ceil((trialEndsViaStripe.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)))
          inStripeTrialByDate = now < trialEndsViaStripe
        } else {
          const periodEnd = sub.items.data[0]?.current_period_end
          if (periodEnd) renewalDate = new Date(periodEnd * 1000)
        }
      }
    } catch {
      // non-fatal
    }
  }

  const accessActive = restaurant?.active ?? (hasStripe ? stripeAccessActive : now < trialEnd)
  const inTrial = accessActive && !hasStripe && now < trialEnd
  const showingTrial = inTrial || inStripeTrialByDate
  const effectiveDaysLeft = inStripeTrialByDate ? (stripeTrialDaysLeft ?? daysLeft) : daysLeft
  const effectiveTrialEnd = inStripeTrialByDate ? (trialEndsViaStripe ?? trialEnd) : trialEnd
  const effectiveTrialProgress = Math.round(((30 - effectiveDaysLeft) / 30) * 100)

  const usedLocations = locationCount ?? 0
  const usedCompetitors = competitorCount ?? 0

  const dateLabel = (date: Date) => date.toLocaleDateString('en-US', { month:'long', day:'numeric', year:'numeric' })
  const status = !accessActive ? 'Inactive' : showingTrial ? 'Free trial' : 'Active'
  const action = !accessActive ? 'Reactivate subscription' : hasStripe ? 'Manage subscription' : 'Add payment method'
  const billingUrl = accessActive && hasStripe ? '/api/billing-portal' : '/api/create-checkout'

  return <div className={styles.billing}>
    <header className={styles.heading}>
      <h1><HeadingText display>Billing</HeadingText></h1>
      <p>Manage your subscription, plan and payment details.</p>
    </header>

    <section aria-labelledby="subscription-title" className={styles.section}>
      <h2 id="subscription-title">Subscription</h2>
      <div className={styles.group}>
        <div className={styles.row}>
          <div>
            <h3>Current plan <span className={styles.status} data-status={status}>{status}</span></h3>
            <p><strong>{meta.label}</strong> · ${meta.price} per month</p>
            {renewalDate && <p>Renews {dateLabel(renewalDate)}</p>}
            {!accessActive && <p>Reactivate to resume review management.</p>}
          </div>
          <a target="_blank" rel="noopener" href={billingUrl} className="btn btn-primary btn-sm">
            {action} <IconExternal s={12} />
          </a>
        </div>
        {showingTrial && <div className={styles.trial}>
          <div><strong>Trial · day {Math.max(0, 30-effectiveDaysLeft)} of 30</strong>
            <span>{effectiveDaysLeft} {effectiveDaysLeft === 1 ? 'day' : 'days'} remaining</span></div>
          <progress aria-label="Free trial progress" max={100} value={Math.max(0, Math.min(effectiveTrialProgress,100))} />
          <p>No charge until {dateLabel(effectiveTrialEnd)}. Cancel any time before then.</p>
        </div>}
      </div>
    </section>

    <section aria-labelledby="usage-title" className={styles.section}>
      <h2 id="usage-title">Plan usage</h2>
      <div className={styles.usage}>
        <UsageBar used={usedLocations} total={limits.locations} label="Locations" />
        <UsageBar used={usedCompetitors} total={limits.competitors * Math.max(usedLocations,1)} label="Competitor slots" />
      </div>
    </section>

    <section aria-labelledby="plans-title" className={styles.section}>
      <header className={styles.sectionHeading}><h2 id="plans-title">Change plan</h2>
        {hasStripe && <p>Stripe prorates plan changes.</p>}
      </header>
      <div className={styles.group}>
        {PLAN_ORDER.map((p,i)=>{
          const m = PLAN_META[p], features = PLAN_FEATURES[p]
          const isCurrent = p === plan
          const isUpgrade = i > PLAN_ORDER.indexOf(plan)
          return <article key={p} className={styles.plan} data-current={isCurrent}>
            <div className={styles.planSummary}>
              <h3>{m.label}{isCurrent && <span className={styles.status}>Current plan</span>}</h3>
              <p><strong>${m.price}</strong> per month</p>
              <p>{m.locations === 1 ? '1 location' : `Up to ${m.locations} locations`} · {m.competitors} competitor slots per location</p>
              <p>{m.tagline}</p>
            </div>
            {!isCurrent && <a target="_blank" rel="noopener" className="btn btn-quiet btn-sm"
              href={hasStripe ? '/api/billing-portal' : `/api/create-checkout?plan=${p}`}>
              {isUpgrade ? 'Upgrade to ' : 'Downgrade to '}{m.label}
            </a>}
            <details className={styles.features}>
              <summary>What’s included</summary>
              <ul>
                {features.features.map(feature=><li key={feature}><IconCheck s={12} />{feature}</li>)}
                {features.missing.map(feature=><li key={feature} data-unavailable><IconX s={11} />{feature}<span className="sr-only"> · Unavailable on this plan</span></li>)}
              </ul>
            </details>
          </article>
        })}
      </div>
    </section>

    <section aria-labelledby="support-title" className={styles.section}>
      <h2 id="support-title">Billing help</h2>
      <div className={styles.group}>
        <div className={styles.row}>
          <div><h3>Contact support</h3><p>Get help with your plan or payment.</p></div>
          <a href="mailto:support@replova.app" className="btn btn-quiet btn-sm">Email support <IconExternal s={12} /></a>
        </div>
        {hasStripe && <details className={styles.refunds}>
          <summary>Refund policy</summary>
          {refundSections.map(section=><section key={section.heading}>
            <h3>{section.heading}</h3>{section.content}
          </section>)}
        </details>}
      </div>
    </section>
  </div>
}
