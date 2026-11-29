import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('the final homepage heading leads directly to the navbar demo action', async () => {
  const [home, chrome] = await Promise.all([
    readFile('app/page.tsx', 'utf8'),
    readFile('components/MarketingChrome.tsx', 'utf8'),
  ])
  assert.match(home, /<h2>See Replova in action\.<\/h2>\s*<DemoCta \/>\s*<\/header>\s*<\/section>/)
  assert.match(chrome, /<DemoCta industry=\{industry\} \/>/)
  assert.match(chrome, /<IndustryDemoLink industry=\{industry\} className="btn btn-primary lp-demo-cta">/)
})
