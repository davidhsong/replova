import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

// Run with the local site URL as the first argument. The AI response is controlled
// so the test can switch products while a request is in flight.
const origin = process.argv[2] ?? 'http://localhost:3000'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  page.setDefaultTimeout(10000)
  await page.goto(origin)
  const product = page.getByRole('combobox', { name: 'Product', exact: true })
  await product.selectOption('Dot')
  let release
  const gate = new Promise(resolve => { release = resolve })
  await page.route('**/api/demo/chat', async route => {
    assert.equal(route.request().postDataJSON().product, 'Dot')
    await gate
    await route.fulfill({ json: { answer: 'A response for the Dot conversation.' } })
  })
  await page.getByRole('button', { name: 'Which themes repeat?' }).click()
  await product.selectOption('Tap')
  const response = page.waitForResponse(res => res.url().endsWith('/api/demo/chat'))
  release()
  await response
  assert.equal(await page.getByRole('log').innerText(), '')
  await product.selectOption('Dot')
  await page.getByRole('log').getByText('A response for the Dot conversation.', { exact: false }).waitFor()

  const grid = page.locator('.research-proof-grid')
  await page.mouse.move(0, 50)
  await grid.evaluate(el => window.scrollTo({ top: scrollY + el.getBoundingClientRect().top - 110, behavior: 'instant' }))
  const plaques = grid.locator('a')
  assert.equal(await plaques.count(), 4)
  const positions = () => plaques.evaluateAll(links => links.map(link => {
    const box = link.getBoundingClientRect()
    return [box.left + scrollX, box.top + scrollY, box.width, box.height]
  }))
  const before = await positions()
  for (const link of await plaques.all()) {
    await link.hover()
    await page.waitForTimeout(350)
    assert.deepEqual(await positions(), before)
  }
  console.log('Verified product-scoped replies and stationary research links.')
} finally {
  await browser.close()
}
