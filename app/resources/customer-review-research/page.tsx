import { EditorialTitle } from '@/components/brand/EditorialTitle'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowIcon } from '@/components/MarketingChrome'
import { MarketingPage, PageHero } from '@/components/marketing/MarketingPage'
import { ResearchPlaque } from '@/components/marketing/ResearchProof'
import { reviewStudies } from '@/lib/reviewStudies'
import { createPageMetadata } from '@/lib/seo'

export const metadata: Metadata = createPageMetadata({
  title: 'What research says about customer reviews',
  description: 'An evidence brief on review ratings, management responses, purchase behavior, and the limits of applying published findings to local businesses.',
  path: '/resources/customer-review-research',
})

export default function CustomerReviewResearchPage() {
  return (
    <MarketingPage panel>
      <PageHero title="What published research says" accent="about customer reviews."
        lead="Ratings and replies matter, but context matters too. This brief separates the findings from the assumptions so business owners can make practical decisions without treating one study as a guarantee.">
        <Link href="/resources" className="editorial-link">← Resource center</Link>
      </PageHero>

      <div className="editorial-wrap editorial-body">
        <div className="research-page-summary" aria-label="Evidence summary">
          <div><strong>4</strong><span>published research sources</span></div>
          <div><strong>4</strong><span>distinct study settings</span></div>
        </div>

        <div className="research-findings">
          {reviewStudies.map(item => (
            <article className="research-finding" id={item.id} key={item.id}>
              <div className="research-finding-heading"><span>{item.label}</span><EditorialTitle lead={item.heading[0]} accent={item.heading[1]} /></div>
              <div className="research-finding-body">
                <ResearchPlaque study={item} />
                <dl><div><dt>How it was studied</dt><dd>{item.method}</dd></div><div><dt>What not to assume</dt><dd>{item.limit}</dd></div></dl>
              </div>
            </article>
          ))}
        </div>

        <section className="research-application">
          <EditorialTitle lead="Use reviews" accent="to improve the operation." />
          <div>
            <p>Replova’s product model follows the part of the research that travels across categories: collect authentic feedback, respond with context, find repeated patterns, and give an owner control over what changes.</p>
            <ul><li>Keep ratings and review text together.</li><li>Separate one-off recovery work from recurring issues.</li><li>Draft replies without removing human approval.</li><li>Turn supported patterns into specific Playbook changes.</li></ul>
            <Link href="/dashboard-preview" className="btn btn-primary">See the workflow <ArrowIcon /></Link>
          </div>
        </section>
      </div>
    </MarketingPage>
  )
}
