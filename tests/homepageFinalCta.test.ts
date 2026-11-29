import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('the final homepage heading leads directly to the navbar demo action', async () => {
  const [home, chrome, booking] = await Promise.all([
    readFile('app/page.tsx', 'utf8'),
    readFile('components/MarketingChrome.tsx', 'utf8'),
    readFile('components/marketing/IndustryBooking.tsx', 'utf8'),
  ])
  assert.match(home, /<h2 className="split-heading split-inline"><span>See Replova<\/span>.*<span>in action<\/span><\/h2>\s*<DemoCta \/>\s*<\/header>\s*<\/section>/)
  assert.match(chrome, /<DemoCta industry=\{industry\} \/>/)
  assert.equal(home.match(/<DemoCta \/>/g)?.length, 2)
  assert.match(booking, /className="btn btn-primary lp-demo-cta"/)
})
