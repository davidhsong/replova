import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { featuredIndustries, industryLinks } from '../lib/marketingNavigation'
import { getIndustrySolution, industrySolutions } from '../lib/industrySolutions'

test('public industry destinations match the seven navbar entries in order', () => {
  const slugs = featuredIndustries.map(([, , slug]) => slug)
  assert.equal(slugs.length, 7)
  assert.deepEqual(industrySolutions.map(s => s.slug), slugs)
  assert.deepEqual(industryLinks.map(([, , href]) => href), slugs.map(slug => '/industries/' + slug))
  assert.equal(getIndustrySolution('dental-practices'), undefined)
})

test('home, Resources and industries close with a primary CTA and a separate ordinary footer link', async () => {
  const [home, resources, industry, closing, chrome, booking] = await Promise.all([
    'app/page.tsx', 'app/resources/page.tsx', 'app/industries/[slug]/page.tsx',
    'components/marketing/ClosingDemo.tsx', 'components/MarketingChrome.tsx',
    'components/marketing/IndustryBooking.tsx',
  ].map(path => readFile(path, 'utf8')))
  assert.match(home, /className="home-close"[\s\S]*?accent="customers return to\."[\s\S]*?<DemoCta \/>[\s\S]*?<\/section>\s*<\/main>/)
  assert.match(resources, /className="resources-demo"><a className="demo-button" href="\/demo">Request a demo/)
  assert.match(industry, /<ClosingDemo industry=\{slug\} \/>\s*<\/MarketingPage>/)
  assert.match(closing, /<EditorialTitle[^>]+lead="See Replova" accent="in action\." \/>\s*<DemoCta industry=\{industry\} \/>/)
  assert.match(chrome, /<IndustryDemoLink key=\{label\} industry=\{industry\}>\{label\}<\/IndustryDemoLink>/)
  assert.match(booking, /<RollingLabel>Request a demo<\/RollingLabel>/)
})
