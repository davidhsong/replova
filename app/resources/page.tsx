import type { Metadata } from 'next'
import { PublicPagePanel } from '@/components/marketing/PublicPagePanel'
import { createPageMetadata } from '@/lib/seo'

export const metadata: Metadata = createPageMetadata({
  title: 'Resources',
  description: 'Practical guides to private feedback, public review replies, review requests, and customer retention research.',
  path: '/resources',
})

export default function ResourcesPage() {
  return (
    <PublicPagePanel>
      <main id="main-content" className="resources-panel">
        <header className="resources-intro">
          <h1 className="comparison-heading">Make customer feedback <em>useful.</em></h1>
          <p>Find recurring issues, respond to public reviews, and follow up with the context of how your business runs.</p>
          <nav className="resources-nav" aria-label="Resource topics">
            <a href="#insights">Private Feedback</a>
            <a href="#replying">Public Review Replies</a>
            <a href="#requests">Review Requests</a>
            <a href="#research">Published Research</a>
          </nav>
        </header>

        <div className="resources-guides">
          <article id="insights">
            <h2>Act on <em>private feedback.</em></h2>
            <p>Start in Feedback, filter to a location, and open the original reports behind a recurring issue.</p>
            <ul>
              <li>Separate urgent follow-up from patterns worth investigating.</li>
              <li>Check when and where the issue recurs. Review any relevant policies, team handoffs, or schedules you have connected.</li>
              <li>Review the next step in Replova, then compare later feedback on the same issue.</li>
            </ul>
          </article>
          <article id="replying">
            <h2>Reply to <em>public reviews.</em></h2>
            <p>A useful reply acknowledges the experience and offers a next step when something went wrong.</p>
            <ul>
              <li><strong>Positive reviews</strong> Thank the customer for a specific detail they shared.</li>
              <li><strong>Critical reviews</strong> Acknowledge the impact and move account details or resolution to a private channel.</li>
              <li><strong>Ratings without comments</strong> Keep the reply brief and stick to what the reviewer shared.</li>
            </ul>
          </article>
          <article id="requests">
            <h2>Ask for <em>honest reviews.</em></h2>
            <p>Make the option easy to find after a real visit or purchase, regardless of the customer’s experience.</p>
            <ul>
              <li>Use neutral language and follow the review platform’s rules.</li>
              <li>For Google, use the business’s direct review link when available. The customer writes and posts their own review.</li>
              <li>Honor opt-outs. Avoid rewards, pressure, or requests based on a customer’s rating.</li>
            </ul>
          </article>
          <article id="research">
            <h2>Read the <em>published research.</em></h2>
            <p>Explore research on public ratings, management replies, service recovery, and repeat purchases. Each study explains what was measured and where the finding applies.</p>
            <a className="resources-link" href="/customer-retention-research">Read the research <span aria-hidden="true">&rarr;</span></a>
            <a className="resources-link" href="/resources/customer-review-research">Explore more review studies <span aria-hidden="true">&rarr;</span></a>
          </article>
        </div>
        <div className="resources-demo"><a className="demo-button" href="/demo">Request a demo <span aria-hidden="true">&rarr;</span></a></div>
      </main>
    </PublicPagePanel>
  )
}
