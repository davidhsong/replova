import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('the homepage and industry pages close with the same attributed demo action', async () => {
  const [home, index, industry, closing, chrome, booking] = await Promise.all([
    'app/page.tsx',
    'app/industries/page.tsx',
    'app/industries/[slug]/page.tsx',
    'components/marketing/ClosingDemo.tsx',
    'components/MarketingChrome.tsx',
    'components/marketing/IndustryBooking.tsx',
  ].map(path => readFile(path, 'utf8')))
  assert.match(home, /<ClosingDemo \/>\s*<\/main>/)
  assert.match(index, /<ClosingDemo \/>\s*<\/MarketingPage>/)
  assert.match(industry, /<ClosingDemo industry=\{slug\} \/>\s*<\/MarketingPage>/)
  assert.match(closing, /<span>See Replova<\/span>.*<span>in action<\/span><\/h2>\s*<DemoCta industry=\{industry\} \/>/)
  assert.match(chrome, /<DemoCta industry=\{industry\} \/>/)
  assert.match(booking, /className="btn btn-primary lp-demo-cta"/)
})
