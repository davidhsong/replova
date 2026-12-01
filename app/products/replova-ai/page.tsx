import { LiveDashboardDemo } from '@/components/marketing/LiveDashboardDemo'
import { ProductPage } from '@/components/marketing/ProductPage'
import { createPageMetadata } from '@/lib/seo'

const description = 'Replova AI is in development to bring reviews from connected platforms and private Replova Dot and Tap feedback into one view of what customers are saying.'
export const metadata = createPageMetadata({ tabTitle: 'AI', title: 'Replova AI · Review and feedback insights in development', description, path: '/products/replova-ai' })

export default function ReplovaAIPage() {
  return <ProductPage name="Replova AI" description={description} status="In progress" demo={<LiveDashboardDemo />}
    sectionTitle="What we’re building"
    details={[
      ['Connect your review accounts', 'Connect your Google Business Profile and other supported review accounts. Replova AI will pull reviews from connected platforms into one overview, with each review’s source and location visible.'],
      ['Compare public reviews and private feedback', 'See public reviews alongside private feedback from Replova Dot and Tap. Compare sentiment and recurring themes across sources and locations, then read the original comments for context.'],
      ['Turn insights into action', 'See what customers praise, what keeps going wrong, and where a fix is worth testing. Edit AI-drafted replies before publishing to supported review platforms. Automatic publishing is planned as an opt-in setting.'],
    ]} />
}
