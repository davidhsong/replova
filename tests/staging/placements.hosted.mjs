import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright-core'

const origin = 'https://replova-staging.vercel.app'
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, 'https://yhoblsunpmheyoqtdlvu.supabase.co')
const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
)
const take = (result) => {
  assert.ifError(result.error)
  return result.data
}
const browser = await chromium.launch()
const accounts = []
async function owner() {
  const email = 'placement-qa-' + randomUUID() + '@example.invalid',
    password = randomBytes(32).toString('base64url')
  const user = take(await db.auth.admin.createUser({ email, password, email_confirm: true })).user
  const account = { user, email }
  accounts.push(account)
  const [ws] = take(
    await db.rpc('provision_replova_account_workspace', {
      p_auth_user_id: user.id,
      p_verified_email: email,
      p_workspace_name: 'Placement QA',
      p_plan: 'growth',
    }),
  )
  account.ws = ws.workspace_id
  take(
    await db
      .from('accounts')
      .update({ terms_accepted_at: new Date().toISOString() })
      .eq('auth_user_id', user.id),
  )
  const loc = take(
    await db
      .from('restaurants')
      .insert({
        workspace_id: ws.workspace_id,
        owner_email: email,
        name: 'Downtown QA',
        active: true,
        pilot_timezone: 'America/Los_Angeles',
      })
      .select('id')
      .single(),
  ).id
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  assert.equal(
    (
      await ctx.request.post(origin + '/api/auth/password/login', {
        headers: { origin },
        data: { email, password },
      })
    ).status(),
    200,
  )
  return { loc, ctx, page: await ctx.newPage() }
}
try {
  const { loc, page, ctx } = await owner()
  const seeds = [
    ['Dot A', 'Dot', 'Front desk', 18],
    ['Tap B', 'Tap', 'Front desk', 10],
    ['Tap C', 'Tap', 'Entrance', 24],
    ['Dot D', 'Dot', 'Lounge', 7],
    ['Dot E', 'Dot', 'Lounge', 0],
  ]
  const ids = [],
    evidence = []
  for (const [name, product, placement, n] of seeds) {
    const id = take(
      await db.rpc('tap_assign_device', {
        p_location: loc,
        p_unit: null,
        p_name: name,
        p_product: product,
        p_spot: placement,
        p_zone: 'America/Los_Angeles',
      }),
    )
    ids.push(id)
    const { placement_id } = take(
      await db.from('tap_placards').select('placement_id').eq('id', id).single(),
    )
    const entries = Array.from({ length: name === 'Tap C' ? n - 1 : n }, () => ({
      id: randomUUID(),
      placard_id: id,
      placement_id,
      location_id: loc,
      is_test: false,
      rating: 4,
      comment: '',
      analysis_status: 'ready',
    }))
    if (entries.length) take(await db.from('tap_feedback').insert(entries))
    if (name === 'Tap C') evidence.push(...entries.map((row) => row.id))
  }
  const guest = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  })
  const form = await guest.newPage()
  const link = origin + '/t/' + ids[2]
  await form.goto(link)
  const encounter = await form.locator('[name="encounter"]').inputValue()
  await form.getByLabel('4', { exact: true }).check()
  const invalid = await guest.request.post(link + '?visit=' + encounter, {
    form: { rating: '8', comment: '', encounter },
  })
  assert.match(await invalid.text(), /Choose a rating/)
  await guest.request.get(link)
  const response = guest.request.post(link + '?visit=' + encounter, {
    form: { rating: '4', comment: '', encounter },
  })
  await form.getByRole('button', { name: 'Send feedback' }).click()
  assert.match(await (await response).text(), /Your feedback was received/)
  await form.getByText('Your feedback was received.', { exact: false }).waitFor()
  await form.goto(link + '?visit=' + encounter)
  await form.getByText('Your feedback was received.', { exact: false }).waitFor()
  evidence.push(encounter)
  await form.goto(link + '?test=1')
  await form.getByLabel('5', { exact: true }).check()
  await form.getByRole('button', { name: 'Send feedback' }).click()
  const reportURL = origin + '/dashboard/feedback?location=' + loc
  const report = page.getByRole('region', { name: 'Feedback by placement' })
  await page.goto(origin + '/dashboard')
  await page.getByRole('link', { name: /Front desk collected 28/ }).click()
  for (const range of ['7 days', '90 days', 'All time', '30 days']) {
    await report.getByRole('link', { name: range, exact: true }).click()
    await report.getByText('59 submissions', { exact: true }).waitFor()
  }
  await page.goto(reportURL + '&start=2020-01-01&end=2020-01-07')
  await report.getByText('No customer submissions in this period.').waitFor()
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(reportURL)
    await report.getByText('Front desk collected 28 responses, 4 more than Entrance.').waitFor()
    assert.equal(await report.getByText('59 submissions', { exact: true }).count(), 1)
    const detail = report.getByLabel('Device contributions for Front desk')
    await detail.focus()
    await page.keyboard.press('Enter')
    await report.getByText('Dot A · 18', { exact: true }).waitFor()
    await report.getByRole('button', { name: 'By device' }).focus()
    await page.keyboard.press('Space')
    await report.getByText('Tap C collected 24 responses, 6 more than Dot A.').waitFor()
    await report.getByRole('link', { name: /Dot E/ }).waitFor()
    await report.getByRole('combobox', { name: /product/i }).selectOption('Dot')
    await report.getByText('25 submissions', { exact: true }).waitFor()
    await report.getByRole('button', { name: 'By product' }).click()
    const tree = await report.ariaSnapshot()
    assert.match(tree, /2 devices deployed/)
    assert.match(tree, /3 devices deployed/)
    assert.match(tree, /34/)
    assert.match(tree, /25/)
    console.log('Verified chart views at width', width)
    const box = await report.boundingBox()
    assert.ok(box.width <= width && box.x + box.width <= width + 1, 'Report fits ' + width)
  }
  await report.getByRole('button', { name: 'By device' }).click()
  await report.getByRole('combobox', { name: /product/i }).selectOption('All')
  await report.getByRole('link', { name: /Tap C/ }).click()
  await page.getByText(/24 matching submissions/).waitFor()
  assert.deepEqual(
    (
      await page
        .locator('article[id^="entry-"]')
        .evaluateAll((nodes) => nodes.map((n) => n.id.slice(6)))
    ).sort(),
    evidence.sort(),
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(origin + '/dashboard/dot')
  const create = page
    .locator('form')
    .filter({ has: page.getByRole('button', { name: 'Create device link' }) })
  await create.getByLabel('Device name').fill('Mobile unit')
  await create.getByLabel('Placement', { exact: true }).fill('Front desk')
  await create.getByRole('button').click()
  const unit = page
    .locator('section.pilot-placard')
    .filter({ has: page.getByRole('heading', { name: 'Mobile unit' }) })
  const unitURL = await unit.locator('code').innerText()
  const stable = origin + new URL(unitURL).pathname
  await form.goto(stable)
  await unit.getByText('Move device', { exact: true }).click()
  await unit.getByLabel('Placement', { exact: true }).fill('Window')
  await unit.getByRole('button', { name: 'Save move' }).click()
  await unit.getByText('Dot · Window', { exact: true }).waitFor()
  await form.getByLabel('3', { exact: true }).check()
  await form.getByRole('button', { name: 'Send feedback' }).click()
  await page.getByText('Rename a placement', { exact: true }).click()
  await page.getByLabel('Existing placement').selectOption({ label: 'Front desk' })
  await page.getByLabel('New placement name').fill('Reception')
  await page.getByRole('button', { name: 'Save placement name' }).click()
  await page.goto(reportURL + '&range=all')
  await report.getByText(/Reception collected 29 responses/).waitFor()
  await report.getByRole('button', { name: 'By device' }).click()
  await report.getByRole('button', { name: 'Show all' }).click()
  await report.getByRole('link', { name: /Mobile unit/ }).click()
  await page.getByText(/1 matching submissions/).waitFor()
  assert.match(await page.locator('article[id^="entry-"]').innerText(), /Reception/)
  console.log('Verified fixture, responsive controls, exact feedback IDs, move and rename.')
  const second = await owner()
  await second.page.goto(reportURL)
  assert.equal(await second.page.getByRole('region', { name: 'Feedback by placement' }).count(), 0)
  await second.page.goto(origin + '/dashboard/feedback?source=' + ids[2])
  await second.page.getByText(/0 matching submissions/).waitFor()
  await page.goto(origin + '/dashboard/dot')
  await unit.getByText('Revoke this link', { exact: true }).click()
  await unit.getByRole('button', { name: 'Confirm revocation' }).click()
  await unit.waitFor({ state: 'detached' })
  assert.equal((await ctx.request.get(stable)).status(), 404)
  await page.goto(origin)
  const preview = page
    .locator('[data-preview]')
    .filter({ has: page.getByRole('navigation', { name: 'Dashboard tabs' }) })
    .first()
  await preview
    .getByRole('navigation', { name: 'Dashboard tabs' })
    .getByRole('link', { name: 'Live Devices', exact: true })
    .click()
  await preview.getByRole('heading', { name: 'Device directory' }).waitFor()
  await preview.getByText('Pickup counter', { exact: true }).waitFor()
  console.log(
    'Verified real public submission, duplicate and receipt, test exclusion, exact 24 IDs, 59-response fixture, 320/390/1440px, keyboard and accessibility tree, device setup/move/rename/revoke, owner isolation, and homepage demo.',
  )
} finally {
  await browser.close()
  for (const { ws, user, email } of accounts) {
    if (ws) {
      take(await db.from('restaurants').delete().eq('workspace_id', ws).eq('owner_email', email))
      take(await db.from('business_workspaces').delete().eq('id', ws))
    }
    take(await db.from('accounts').delete().eq('auth_user_id', user.id))
    take(await db.auth.admin.deleteUser(user.id))
  }
}
