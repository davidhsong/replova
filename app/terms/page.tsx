import type { Metadata } from 'next'
import LegalLayout from '@/components/LegalLayout'
import type { LegalSection } from '@/components/LegalLayout'
import { createPageMetadata } from '@/lib/seo'

export const metadata: Metadata = createPageMetadata({
  title: 'Terms of Service',
  description: 'Read the terms governing use of the Replova customer feedback and review management platform.',
  path: '/terms',
})

const sections: LegalSection[] = [
  {
    heading: 'About the service',
    content: (
      <p>
        By accessing or using Replova (&ldquo;the Service&rdquo;), you agree to be bound by these Terms and our{' '}
        <a href="/privacy" style={{ color: 'var(--t1)', textDecoration: 'underline' }}>Privacy Policy</a>.
        Replova Tap collects private ratings and optional comments for a business location. Owners can review submissions and track improvements in Playbooks. Separate Google review tools include AI-generated reply drafts,
        sentiment analysis, competitor rating tracking, review request campaigns, weekly digest emails, and reputation scoring.
      </p>
    ),
  },
  {
    heading: 'Your account',
    content: (
      <p>
        You are responsible for keeping your sign-in email secure. We don&apos;t use passwords. If your inbox is
        compromised, that is sufficient access for someone to sign in as you. You are also responsible for reviewing
        all AI-generated content before posting it publicly.
      </p>
    ),
  },
  {
    heading: 'Connected services',
    content: (
      <p>
        When you connect Google Business, we receive read access to reviews on the connected listing(s) and write
        access to post replies. We use this access only for the features advertised in the product. You can
        disconnect Google at any time from the Settings page. Use of Google data is subject to Google&apos;s own
        Terms of Service and API usage policies.
      </p>
    ),
  },
  {
    heading: 'Replies we post',
    content: (
      <p>
        AI drafts are suggestions, not statements made by Replova. Replies posted to Google appear under your
        account; you are responsible for their content. Auto-reply (if enabled) is bounded by the conditions you
        set in Settings.
      </p>
    ),
  },
  {
    heading: 'Plans, billing, refunds',
    content: (
      <>
        <p style={{ marginBottom: 12 }}>
          Replova offers three monthly plans, with eligible new customers receiving a <strong style={{ color: 'var(--t1)' }}>30-day free trial</strong>:
        </p>
        <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6, paddingLeft: 0, marginBottom: 12 }}>
          {[
            { n: 'Starter', d: '$39/month · 1 location · essential review tools' },
            { n: 'Growth',  d: '$99/month · up to 5 locations · 5 competitor slots · sentiment & scores' },
            { n: 'Agency',  d: '$199/month · up to 15 locations · 10 competitor slots · custom persona & white-label reports' },
          ].map(p => (
            <li key={p.n} style={{ display: 'flex', gap: 8 }}>
              <strong style={{ color: 'var(--t1)', minWidth: 60 }}>{p.n}</strong>
              <span>{p.d}</span>
            </li>
          ))}
        </ul>
        <p>
          Plans renew monthly. After a trial, your card is charged at the start of each monthly billing period. You may cancel or
          change your plan at any time via the Billing page. For full details on refunds, see our{' '}
          <a href="/refunds" style={{ color: 'var(--t1)', textDecoration: 'underline' }}>Refund Policy</a>.
        </p>
      </>
    ),
  },
  {
    heading: 'Acceptable use',
    content: (
      <>
        <p style={{ marginBottom: 10 }}>You agree not to:</p>
        <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6, paddingLeft: 0, marginBottom: 10 }}>
          {[
            'Use the Service for any unlawful purpose or in violation of any applicable regulation',
            'Post or distribute harmful, defamatory, or misleading content using AI-generated drafts',
            'Attempt to reverse-engineer, scrape, or otherwise extract data from the Service',
            'Circumvent any usage limits or plan restrictions',
            "Violate Google's Terms of Service or Policies while using the Google integration",
          ].map(item => (
            <li key={item} style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
              <span style={{ width: 4, height: 4, borderRadius: '50%', background: 'var(--t4)', flexShrink: 0, marginTop: 9 }} />
              {item}
            </li>
          ))}
        </ul>
        <p>We reserve the right to suspend or terminate accounts that violate these terms without prior notice.</p>
      </>
    ),
  },
  {
    heading: 'Data and privacy',
    content: (
      <p>
        We store account and location details, private Tap ratings and comments, and Playbook evidence, authorizations and confirmations. Optional Google features use review content and reply drafts. We also process demo bookings, subscription details and internship applications when you use those services. We do not sell your data. See our{' '}
        <a href="/privacy" style={{ color: 'var(--t1)', textDecoration: 'underline' }}>Privacy Policy</a> for full details.
      </p>
    ),
  },
  {
    heading: 'Account termination',
    content: (
      <p>
        You may delete your account at any time from the Danger zone section in Settings. Deletion removes your account and associated location records. The Privacy Policy describes retention obligations and the time it can take for deleted data to age out of encrypted backups.
        We may also terminate accounts for violation of these Terms.
      </p>
    ),
  },
  {
    heading: 'Warranty and liability',
    content: (
      <p>
        Service is provided &ldquo;as is.&rdquo; To the maximum extent permitted by applicable law, we disclaim all
        warranties, express or implied. We shall not be liable for any indirect, incidental, special, or
        consequential damages, including lost profits or data. Our total liability for any claim shall not exceed
        the amount you paid us in the three months prior to the claim. Either party can terminate with 30 days
        notice. Disputes are resolved in New York.
      </p>
    ),
  },
  {
    heading: 'Changes to terms',
    content: (
      <p>
        We may update these Terms from time to time. We will notify you of material changes via email. Continued
        use of the Service after changes constitutes acceptance of the updated Terms.
      </p>
    ),
  },
]

export default function TermsPage() {
  return (
    <LegalLayout
      page="terms"
      title={['Terms of', 'service']}
      updated="Last updated November 12, 2026"
      sections={sections}
    />
  )
}
