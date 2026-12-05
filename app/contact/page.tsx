import { ArrowIcon } from '@/components/MarketingChrome'
import { MarketingPage, PageHero } from '@/components/marketing/MarketingPage'
import { DemoCta } from '@/components/marketing/IndustryBooking'
import { createPageMetadata } from '@/lib/seo'

export const metadata = createPageMetadata({
  title: 'Contact',
  description: 'Get in touch with the Replova team for support or to see a product demo.',
  path: '/contact',
})

export default function ContactPage() {
  return <MarketingPage>
    <PageHero title="Contact" accent="Replova."
      lead="Reach out for help with your account, feedback devices, or questions about using Replova at your business.">
      <a href="mailto:support@replova.app" className="btn btn-primary">support@replova.app <ArrowIcon /></a>
      <DemoCta />
    </PageHero>
  </MarketingPage>
}
