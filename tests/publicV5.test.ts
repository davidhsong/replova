import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import test from 'node:test'
import { publicV5Link, publicV5Response, publicV5Template } from '../lib/publicV5'
import { accessPortal, liveJourneys } from '../lib/publicV5Journeys'
import { approvedMarketingPages, informationPages, publicV5Routes, type PublicV5Page } from '../lib/publicV5Routes'
import { renderTapForm, renderTapReceipt } from '../lib/tapForm'

test('the v5 route map has all the supplied documents and preserves tour deep links', async () => {
  const pages = (await readdir('public-v5')).filter(file=>file.endsWith('.html'))
    .map(file=>file.slice(0,-5) as PublicV5Page)
  assert.deepEqual(new Set([...pages,...informationPages]),new Set(Object.keys(publicV5Routes)))
  for(const page of informationPages)assert.ok(approvedMarketingPages.includes(page))
  assert.equal(publicV5Link('dashboard.html#desk/outcome/alt'), '/tour#desk/outcome/alt')
  assert.equal(publicV5Link('expired-link.html?type=invite'), '/signin/expired?type=invite')
  for (const page of pages) {
    const html = await publicV5Template(page)
    assert.match(html, /<!doctype html>/)
    assert.match(html, /href="\/v5\/site\.css\?v=/)
  }
})

test('live account controls contain editable blank passwords and omit preview approvals', async () => {
  for (const page of ['signin', 'create-account', 'change-password', 'reset-password'] as const) {
    const html = liveJourneys(page, await publicV5Template(page))
    assert.match(html, /autocomplete="(?:current|new)-password"/)
    assert.doesNotMatch(html, /readonly|cedarvale\.example|Cedarvale-sample|data-fill-password/)
  }
  for (const page of ['access-review', 'accept-invite', 'activate-account'] as const) {
    const html = accessPortal(await publicV5Template(page), 'Business access', '<p>Verified access state</p>')
    assert.doesNotMatch(html, /role=owner|Verified in preview|sample invitation|data-flow="(?:invite|activate-account)"/)
  }
  const updated = await publicV5Template('password-updated')
  assert.doesNotMatch(liveJourneys('password-updated', updated), />Password updated<\/h1>/)
  assert.match(liveJourneys('password-updated', updated, { saved: true }), />Password updated<\/h1>/)
})

test('device-bound feedback keeps server form semantics and a script-free receipt', async () => {
  const response = await renderTapForm('<Business>', 'encounter-id', true, 'Check this input', '$& <text>')
  const html = await response.text()
  assert.equal(response.status, 422)
  assert.match(response.headers.get('cache-control') ?? '', /no-store/)
  assert.match(html, /&lt;Business&gt;<\/p>/)
  assert.match(html, /<form method="post" action="\?visit=encounter-id&amp;test=1">/)
  assert.match(html, /name="encounter" value="encounter-id"/)
  assert.match(html, /\$&amp; &lt;text&gt;<\/textarea>/)
  assert.doesNotMatch(html, /<script\b|<fieldset disabled|Sample visit|Test submission/)
  const receipt = await renderTapReceipt()
  assert.match(await receipt.text(), /Your feedback was received/)
  assert.equal(publicV5Response('404', await publicV5Template('404'), 404).status, 404)
})
