import { EditorialTitle } from '@/components/brand/EditorialTitle'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowIcon } from '@/components/MarketingChrome'
import { MarketingPage, PageHero } from '@/components/marketing/MarketingPage'
import { careerRoleHeading, careerRoles, getCareerRoleBySlug } from '@/lib/careerRoles'
import { createPageMetadata } from '@/lib/seo'
import ApplicationForm from '../ApplicationForm'

type CareerRolePageProps = {
  params: Promise<{ slug: string }>
}

export function generateStaticParams() {
  return careerRoles.map(role => ({ slug: role.slug }))
}

export async function generateMetadata({ params }: CareerRolePageProps): Promise<Metadata> {
  const { slug } = await params
  const role = getCareerRoleBySlug(slug)

  if (!role) return { title: 'Role Not Found', robots: { index: false, follow: false } }

  return createPageMetadata({
    title: role.title,
    description: `${role.summary} No prior experience required. This is a remote, unpaid, learning-first student internship.`,
    path: `/careers/${role.slug}`,
  })
}

export default async function CareerRolePage({ params }: CareerRolePageProps) {
  const { slug } = await params
  const role = getCareerRoleBySlug(slug)
  if (!role) notFound()

  return (
    <MarketingPage panel mainClassName="careers-panel">
      <PageHero title={careerRoleHeading(role).replace(/ intern$/, '')} accent="intern" lead={role.summary}>
        <a href="#apply" className="demo-button capsule-action">Apply for this role <ArrowIcon /></a>
        <Link href="/careers#open-roles" className="career-role-nav-link"><span aria-hidden="true">&larr;</span> View all open roles</Link>
      </PageHero>
      <div className="editorial-wrap editorial-body">
        <article className="career-job-posting">
          <div className="career-job-facts" aria-label="Position details">
            <span>Remote</span><span>8-12 weeks</span><span>8-12 hours/week</span><span>Unpaid</span><span>No office days</span>
          </div>

          <div className="career-job-layout">
            <aside className="career-section-nav" aria-label="Job posting sections">
              <span>In this posting</span>
              <nav>
                <a href="#who-we-are">Who we are</a>
                <a href="#the-role">The role</a>
                <a href="#why-join">Why join</a>
                <a href="#what-you-learn">What you will learn</a>
                <a href="#projects">Learning projects</a>
                <a href="#requirements">Requirements</a>
                <a href="#program-details">Program details</a>
              </nav>
            </aside>

            <div className="career-job-content">
              <section id="who-we-are" className="career-copy-section">
                <div className="career-section-heading"><EditorialTitle lead="Who" accent="we are" /></div>
                <p className="career-lead">Replova helps businesses learn from private customer feedback at each location.</p>
                <p>With Tap, customers leave a rating and optional comment. The owner can read what happened and track a change in a Playbook.</p>
                <p>Replova Core helps teams find recurring issues in customer feedback and track fixes. The work spans product design, software, AI quality, customer research, operations, and handling customer feedback responsibly.</p>
              </section>

              <section id="the-role" className="career-copy-section">
                <div className="career-section-heading"><EditorialTitle lead="The" accent="role" /></div>
                <p className="career-lead">{role.role}</p>
                <p>This is a learning-first internship. You will work alongside a founder or project mentor, receive context before taking on a task, and get regular feedback as you build confidence.</p>
              </section>

              <section id="why-join" className="career-copy-section">
                <div className="career-section-heading"><EditorialTitle lead="Why you" accent="should join" /></div>
                <ul className="career-highlight-list">
                  <li><strong>Learn close to the work</strong><span>See how customer needs become product, research, and operating decisions.</span></li>
                  <li><strong>Build a clear body of evidence</strong><span>Leave with a learning summary and non-confidential work you can discuss in future interviews.</span></li>
                  <li><strong>Get direct feedback</strong><span>Review progress with a founder or project mentor instead of working through an unstructured task list.</span></li>
                  <li><strong>Work around school</strong><span>Schedule approximately 8-12 hours each week around your academic commitments.</span></li>
                </ul>
              </section>

              <section id="what-you-learn" className="career-copy-section">
                <div className="career-section-heading"><EditorialTitle lead="What you" accent="will learn" /></div>
                <ul className="career-bullet-list">{role.learn.map(item => <li key={item}>{item}</li>)}</ul>
              </section>

              <section id="projects" className="career-copy-section">
                <div className="career-section-heading"><EditorialTitle lead="Example" accent="learning projects" /></div>
                <ul className="career-bullet-list">{role.projects.map(item => <li key={item}>{item}</li>)}</ul>
              </section>

              <section id="requirements" className="career-copy-section">
                <div className="career-section-heading"><EditorialTitle lead="Minimum" accent="requirements" /></div>
                <ul className="career-bullet-list">
                  <li>You are at least 18 and currently enrolled in an educational program.</li>
                  <li><strong>No prior startup or professional experience is required.</strong></li>
                  {role.requirements.map(item => <li key={item}>{item}</li>)}
                  <li>You communicate when you are stuck and follow through on agreed learning sessions.</li>
                  <li>You can handle customer information respectfully and keep non-public material confidential.</li>
                </ul>
              </section>

              <section id="program-details" className="career-copy-section">
                <div className="career-section-heading"><EditorialTitle lead="Program" accent="details" /></div>
                <div className="career-program-grid">
                  <div><span>Location</span><strong>Fully remote</strong></div>
                  <div><span>Office days</span><strong>None required</strong></div>
                  <div><span>Duration</span><strong>8-12 weeks</strong></div>
                  <div><span>Time</span><strong>8-12 hours/week</strong></div>
                  <div><span>Experience</span><strong>None required</strong></div>
                  <div><span>Compensation</span><strong>Unpaid</strong></div>
                </div>
                <p className="career-disclosure">This internship is educational and limited in duration. It does not promise or guarantee employment. School credit is supported when your institution permits it, and participation remains subject to school requirements and applicable law where you live.</p>
              </section>
            </div>
          </div>

          <section id="apply" className="career-job-application">
            <div className="career-application-heading">
              <EditorialTitle lead="Apply for" accent="this internship" />
              <p>We care more about curiosity, careful thinking, and follow-through than a polished resume. This application is specific to the {role.title} position.</p>
            </div>
            <ApplicationForm roleKey={role.key} roleTitle={role.title} roleQuestion={role.applicationQuestion} />
          </section>
        </article>
      </div>
    </MarketingPage>
  )
}
