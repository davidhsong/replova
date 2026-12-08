import { HeadingText } from '@/components/HeadingText'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowIcon } from '@/components/MarketingChrome'
import { MarketingPage, PageHero } from '@/components/marketing/MarketingPage'
import { RollingLabel } from '@/components/marketing/RollingLabel'
import { careerRoleHeading, careerRoles } from '@/lib/careerRoles'
import { createPageMetadata } from '@/lib/seo'

export const metadata: Metadata = createPageMetadata({
  title: 'Careers',
  description: 'Join Replova through a learning-first student internship in product, engineering, growth, customer experience, or review intelligence.',
  path: '/careers',
})

export default function CareersPage() {
  return (
    <MarketingPage panel>
      <PageHero title="Learn by building" accent="something real."
        lead={`We offer ${careerRoles.length} unpaid, learning-first internships for students who want a practical view of how a software startup gets built. No prior experience is required.`}>
        <Link href="#open-roles" className="btn btn-primary"><RollingLabel>See open roles</RollingLabel></Link>
      </PageHero>

      <section id="open-roles" className="editorial-wrap editorial-body" aria-labelledby="roles-heading">
        <EditorialTitle id="roles-heading" lead="Open" accent="positions." />
        <div className="role-list">
          {careerRoles.map(role => <Link href={`/careers/${role.slug}`} className="role-link" key={role.key}><strong><HeadingText>{careerRoleHeading(role)}</HeadingText></strong><span>Remote · flexible schedule</span><ArrowIcon diagonal /></Link>)}
        </div>
      </section>
    </MarketingPage>
  )
}
