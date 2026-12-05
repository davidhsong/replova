import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { checkAccessibility } from './checkAccessibility.mjs'

export async function checkConversationWorkspace({
  page,
  client,
  origin,
  location,
  workspace,
  session,
  browser,
  secondSession,
  output,
}) {
  const base = origin + '/dashboard/assistant'
  const shots = output + '/assistant'
  await mkdir(shots, { recursive: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(18000)
  page.setDefaultNavigationTimeout(90000)
  async function shot(name) {
    await page.evaluate(() => document.fonts.ready)
    const mark = await page.evaluateHandle(() => {
      const el = document.createElement('div')
      el.textContent = 'Synthetic test workspace'
      el.setAttribute('aria-hidden', 'true')
      el.style.cssText =
        'position:fixed;right:6px;bottom:3px;z-index:9999;padding:1px 6px;background:#fff;color:#51554b;font:10px system-ui;pointer-events:none'
      document.body.appendChild(el)
      return el
    })
    try {
      await page.screenshot({ path: shots + '/' + name + '.png' })
    } finally {
      await mark.evaluate((el) => el.remove())
    }
  }
  const second = (
    await client.query(
      "insert into restaurants(workspace_id,owner_email,name,active,pilot_timezone) values($1,$2,'North office',true,'UTC') returning id",
      [workspace.id, session.user.email],
    )
  ).rows[0]
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(base + '?location=' + location.id, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.getByRole('heading', { name: 'What would you like to improve?' }).waitFor()
  const source = page.getByRole('button', { name: /Choose a source/ })
  const settings = page.getByRole('button', { name: 'Conversation settings' })
  await source.click()
  await page.getByRole('button', { name:'Business knowledge', exact:true }).click()
  assert.match(await source.innerText(), /Business knowledge/)
  await source.click()
  await settings.click()
  assert.equal(await source.getAttribute('aria-expanded'), 'false')
  assert.equal(await settings.getAttribute('aria-expanded'), 'true')
  await source.click()
  assert.equal(await settings.getAttribute('aria-expanded'), 'false')
  await page.getByRole('button', { name:'Business context', exact:true }).click()
  await checkAccessibility(page, 'conversation start')
  await shot('new-conversation-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('new-conversation-phone')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await page.setViewportSize({ width: 1440, height: 900 })
  const question = 'Create an action plan for our most common complaint.'
  await page.getByRole('button', { name: question }).click()
  const review = page.getByRole('button', { name: /Review action proposal/ })
  await review.waitFor()
  await page.locator('summary').filter({ hasText:'Response activity' }).click()
  await page.getByText('Answer saved', { exact: true }).waitFor()
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin })
  await page.getByRole('button', { name:'Copy', exact:true }).click()
  await page.getByRole('button', { name:'Copied', exact:true }).waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), question)
  await page.getByRole('button', { name:'Edit query' }).click()
  assert.equal(await page.getByRole('textbox', { name:'Your question' }).inputValue(), question)
  await page.getByRole('button', { name:'Cancel edit' }).click()
  assert.equal(await page.getByRole('textbox', { name:'Your question' }).inputValue(), '')
  await review.click()
  await page.getByRole('button', { name: 'Approve and create plan' }).waitFor()
  const inspector = page.getByRole('complementary', { name:'Investigation details' })
  for (const label of ['Progress', 'Context', 'Properties']) {
    const section = inspector.locator('summary').filter({ hasText:new RegExp('^'+label+'$') })
    await section.click()
    assert.equal(await section.evaluate(el => el.parentElement.open), false)
    await section.click()
  }
  const url = page.url()
  const id = new URL(url).searchParams.get('conversation')
  assert.ok(id)
  const {
    rows: [turn],
  } = await client.query('select * from assistant_turns where conversation_id=$1', [id])
  assert.equal(turn.status, 'complete')
  assert.equal(turn.evidence.proposal.location, location.id)
  assert.equal(turn.evidence.result, undefined)
  assert.ok(turn.evidence.sources.some((s) => s.kind === 'Feedback'))
  assert.ok(turn.evidence.sources.some((s) => s.kind === 'Workflow'))
  assert.equal(turn.snapshot.period.location, location.id)
  assert.deepEqual(
    (await client.query('select location_ids from assistant_conversations where id=$1', [id])).rows[0]
      .location_ids,
    [location.id],
  )
  await checkAccessibility(page, 'conversation evidence')
  await shot('investigation-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('evidence-phone')
  await page.getByRole('button', { name: 'Approve and create plan' }).click()
  await page.getByRole('link', { name: /Open corrective plan/ }).waitFor()
  await shot('approved-plan-phone')
  assert.ok(
    (await client.query('select evidence from assistant_turns where id=$1', [turn.id])).rows[0].evidence
      .result.id,
  )
  await page.getByRole('button', { name: 'Close investigation details' }).click()
  await page.reload()
  await page.getByRole('button', { name: /Review action proposal/ }).waitFor()
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('link', { name: 'View history', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Conversation history' })
  await dialog.waitFor()
  assert.ok(await dialog.evaluate(el => {
    const box = el.getBoundingClientRect()
    return Math.abs(box.x + box.width / 2 - innerWidth / 2) < 2 &&
      Math.abs(box.y + box.height / 2 - innerHeight / 2) < 2
  }))
  await dialog
    .locator('article').filter({hasText:question})
    .getByRole('button', { name: 'Rename' })
    .click()
    .catch(async (error) => {
      throw new Error(
        error.message + '\nRendered content: ' + (await page.locator('main').innerText()).slice(-1700),
      )
    })
  await dialog.getByRole('textbox', { name: 'Conversation title' }).fill('Weekly operations review')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.getByRole('button', { name: 'Weekly operations review', exact: true }).waitFor()
  await dialog.locator('article').filter({hasText:'Weekly operations review'}).getByRole('button', { name: 'Pin', exact: true }).click()
  await dialog.getByText(/Pinned ·/).waitFor()
  await shot('conversation-history-phone')
  await dialog.getByRole('searchbox').fill('Weekly operations')
  await dialog.getByRole('button', { name: 'Weekly operations review' }).click()
  await page.getByRole('heading', { name: 'Weekly operations review' }).waitFor()
  await page.getByRole('button', { name: 'New conversation' }).click()
  await page.getByRole('button', { name: 'Conversation settings', expanded:false }).click()
  await page.getByRole('combobox', { name: 'Location', exact: true }).selectOption(second.id)
  await page.getByRole('button', { name: 'What are customers complaining about most?' }).click()
  await page
    .getByText(/There is no customer feedback yet/i)
    .first()
    .waitFor()
  const emptyId = new URL(page.url()).searchParams.get('conversation')
  assert.deepEqual(
    (await client.query('select snapshot from assistant_turns where conversation_id=$1', [emptyId])).rows[0]
      .snapshot.records,
    [],
  )
  await page.route(
    '**/api/dashboard/assistant',
    (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Temporary test failure.' }),
      }),
    { times: 1 },
  )
  await page.getByRole('textbox', { name: 'Your question' }).fill('Which issue should I investigate?')
  await page.getByRole('button', { name: 'Send question' }).click()
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await page.waitForFunction(
    () =>
      document.querySelectorAll('article').length >= 2 &&
      !document.querySelector('[aria-label="Stop answer"]'),
  )
  const retryRows = (
    await client.query(
      'select question,status from assistant_turns where conversation_id=$1 order by created_at',
      [emptyId],
    )
  ).rows
  assert.equal(retryRows.length, 2)
  assert.equal(retryRows[1].status, 'complete')
  const grants = (
    await client.query(
      "select has_table_privilege('authenticated','assistant_turns','SELECT') as client_read, has_table_privilege('anon','assistant_conversations','INSERT') as guest_write",
    )
  ).rows[0]
  assert.deepEqual(grants, { client_read: false, guest_write: false })
  await page.getByRole('textbox', { name: 'Your question' }).fill('Examine the customer handoff procedure.')
  await page.getByRole('button', { name: 'Send question' }).click()
  await page.getByRole('status').filter({ hasText: 'Preparing answer' }).waitFor()
  await page.getByRole('button', { name: 'Details', exact: true }).click()
  await page
    .getByRole('complementary', { name: 'Investigation details' })
    .getByText(/^North office ·/)
    .waitFor()
  await page
    .getByRole('complementary', { name: 'Investigation details' })
    .getByText('Preparing answer', { exact: true })
    .waitFor()
  await shot('retrieving-answer-phone')
  await page.getByRole('button', { name: 'Close investigation details' }).click()
  await page.getByRole('button', { name: 'Stop answer' }).click()
  await page.getByText('Generation stopped.', { exact: false }).first().waitFor()
  await page.reload()
  await page.getByText('Generation stopped.', { exact: false }).first().waitFor()
  assert.equal(
    (
      await client.query(
        'select status from assistant_turns where conversation_id=$1 order by created_at desc limit 1',
        [emptyId],
      )
    ).rows[0].status,
    'stopped',
  )
  const stopped = (
    await client.query(
      'select evidence from assistant_turns where conversation_id=$1 order by created_at desc limit 1',
      [emptyId],
    )
  ).rows[0]
  assert.ok(
    stopped.evidence.sources.some(
      (s) =>
        s.kind === 'Procedure' &&
        s.label.includes('Customer handoff') &&
        new URL(s.href, origin).searchParams.has('procedure'),
    ),
  )
  await page.goto(base + '?location=' + location.id)
  await page.getByRole('textbox', { name: 'Your question' }).fill('Who works here?')
  await page.getByRole('button', { name: 'Send question' }).click()
  await page.getByRole('button', { name: /View evidence/ }).waitFor()
  const rosterId = new URL(page.url()).searchParams.get('conversation')
  const roster = (
    await client.query('select snapshot from assistant_turns where conversation_id=$1', [rosterId])
  ).rows[0]
  assert.ok(roster.snapshot.directoryAnswer)
  assert.equal(roster.snapshot.evidence.sources[0].kind, 'Team')
  await page.getByRole('button', { name: 'New conversation' }).click()
  await page.getByRole('textbox', { name: 'Your question' }).fill('What did our last investigation find?')
  await page.getByRole('button', { name: 'Send question' }).click()
  await page.getByRole('button', { name: /View evidence/ }).waitFor()
  const historicalId = new URL(page.url()).searchParams.get('conversation')
  const historical = (
    await client.query('select evidence from assistant_turns where conversation_id=$1', [historicalId])
  ).rows[0].evidence.sources.filter((s) => s.kind === 'Investigation')
  assert.ok(historical.some((s) => new URL(s.href, origin).searchParams.get('conversation') === id))
  assert.ok(historical.every((s) => new URL(s.href, origin).searchParams.get('conversation') !== emptyId))
  await page.goto(origin + '/dashboard/agents')
  const directory = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Operational agents', exact: true }) })
    .last()
  await directory.getByRole('button', { name: 'Star Workspace investigation', exact: true }).click()
  await directory.getByRole('button', { name: 'Starred', exact: true }).click()
  assert.equal(await directory.getByRole('listitem').count(), 1)
  await directory.getByRole('button', { name: 'All systems', exact: true }).click()
  await directory.getByRole('searchbox').fill('nonexistent capability')
  await directory.getByText('No matching agents.').waitFor()
  await directory.getByRole('searchbox').fill('')
  await page.setViewportSize({ width: 1440, height: 900 })
  await checkAccessibility(page, 'operational agents directory')
  await shot('agents-directory')
  await directory.getByRole('link', { name: 'Provider coordination', exact: true }).click()
  await page.getByRole('heading', { name: 'Recent execution history' }).waitFor()
  await page.goto(origin + '/dashboard/agents/feedback')
  await page.getByRole('link', { name: 'Manage feedback settings' }).waitFor()
  const {
    rows: [sample],
  } = await client.query('select id from tap_feedback where location_id=$1 and not is_test limit 1', [
    location.id,
  ])
  await client.query(
    "update tap_feedback set attempts=1,lease=gen_random_uuid(),analysis_status='working' where id=$1",
    [sample.id],
  )
  await client.query("update tap_feedback set analysis_status='failed',lease=null where id=$1", [sample.id])
  await page.reload()
  const failure = page
    .locator('details')
    .filter({ has: page.locator('summary small').filter({ hasText: 'failed' }) })
    .first()
  await failure.locator('summary').click()
  await failure.getByText(/^Finished /).waitFor()
  await page.goto(origin + '/dashboard/agents/investigation')
  await page.locator('summary').filter({ hasText: question }).first().click()
  await page.getByRole('link', { name: 'Inspect evidence and outcome' }).first().waitFor()
  await page.getByText('Owner approved · internal plan saved', { exact: true }).waitFor()
  await checkAccessibility(page, 'operational agent details')
  await shot('agent-investigation')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await shot('agent-investigation-phone')
  const other = await browser.newContext()
  try {
    await other.addCookies([
      {
        name: 'sb-127-auth-token',
        value: 'base64-' + Buffer.from(JSON.stringify(secondSession)).toString('base64url'),
        url: origin,
      },
    ])
    const response = await other.request.post(origin + '/api/dashboard/assistant', {
      headers: { origin },
      data: { id: turn.id, threadId: id, question },
    })
    assert.equal(response.status(), 403)
    const separate = await other.newPage()
    await separate.goto(origin + '/dashboard/agents/investigation')
    assert.equal(await separate.locator('a[href*="' + id + '"]').count(), 0)
  } finally {
    await other.close()
  }
  await client.query('update restaurants set active=false where id=$1', [second.id])
  try {
    const revoked = await page.request.post(origin + '/api/dashboard/assistant', {
      headers: { origin },
      data: { id: turn.id, threadId: emptyId, question },
    })
    assert.equal(revoked.status(), 403)
  } finally {
    await client.query('update restaurants set active=true where id=$1', [second.id])
  }
  await page.goto(url)
  await page.getByRole('heading', { name: 'Weekly operations review' }).waitFor()
  await page
    .getByRole('navigation', { name: 'Conversation controls' })
    .getByRole('button', { name: 'History', exact: true })
    .click()
  const item = dialog.locator('article').filter({ hasText: 'Weekly operations review' })
  await item.getByRole('button', { name: 'Unpin' }).click()
  await item.getByRole('button', { name: 'Archive' }).click()
  await item.waitFor({ state: 'detached' })
  assert.equal(
    (await client.query('select archived from assistant_conversations where id=$1', [id])).rows[0].archived,
    true,
  )

  const { rows: [older] } = await client.query(
    `insert into tap_feedback(id,location_id,placard_id,placement_id,created_at,rating,comment,is_test,analysis_status)
     select gen_random_uuid(),location_id,id,placement_id,current_date - interval '400 days',
       4,'Historical feedback for the all-time period.',false,'ready'
     from tap_placards where location_id=$1 limit 1
     returning (created_at::date - 1)::text as start_day`,
    [location.id],
  )
  const { rows: [{ total }] } = await client.query(
    'select count(*)::int as total from tap_feedback where location_id=$1 and not is_test',
    [location.id],
  )
  await page.goto(base + '?location=' + location.id + '&range=all')
  await page.getByRole('button', { name: 'Conversation settings' }).click()
  const dateRange = page.getByRole('combobox', { name: 'Date range' })
  assert.equal(await dateRange.inputValue(), 'all')
  await dateRange.selectOption('custom')
  const longQuestion = 'Summarize our customer feedback across the full history.'
  const draft = page.getByRole('textbox', { name: 'Your question' })
  await draft.fill(longQuestion)
  await page.getByRole('button', { name: 'Send question' }).click()
  await page.getByRole('alert').filter({ hasText: 'Custom dates can span up to one year' }).waitFor()
  assert.equal(await draft.inputValue(), longQuestion)
  assert.equal(new URL(page.url()).searchParams.has('conversation'), false)
  await dateRange.selectOption('all')
  await page.getByRole('button', { name: 'Send question' }).click()
  await page.locator('summary').filter({ hasText: /Response activity · \d+ steps/ }).waitFor()
  const allTimeId = new URL(page.url()).searchParams.get('conversation')
  const { rows: [allTime] } = await client.query(
    `select c.start_day::text as start_day, t.snapshot, t.evidence
     from assistant_conversations c join assistant_turns t on t.conversation_id=c.id where c.id=$1`,
    [allTimeId],
  )
  assert.equal(allTime.start_day, older.start_day)
  assert.equal(allTime.snapshot.period.start, older.start_day)
  assert.equal(allTime.evidence.metrics.find(metric => metric.label === 'Responses').current, total)
  assert.deepEqual(errors, [])
  console.log(
    'Passed conversation retrieval, all-time scope and custom date recovery, tenant denial, approval, history, failure recovery, desktop and phone checks.',
  )
}
