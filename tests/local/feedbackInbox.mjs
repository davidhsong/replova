import assert from 'node:assert/strict'
import { checkAccessibility } from './checkAccessibility.mjs'

export async function checkFeedbackInbox({
  page,
  browser,
  origin,
  client,
  secondSession,
  location,
  device,
  output,
  cron,
}) {
  const clientErrors = []
  page.on('pageerror', (error) => clientErrors.push(error.message))
  page.setDefaultTimeout(60000)
  page.setDefaultNavigationTimeout(120000)
  const base = origin + '/dashboard/feedback'
  const query = (sql, params) => client.query(sql, params)
  const panel = page.getByRole('complementary', { name: 'Submission details' })
  const insert = async (text, rating, status) =>
    (
      await query(
        `insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status)
    values(gen_random_uuid(),$1,$2,$3,$4,false,$5) returning id`,
        [location.id, device.id, rating, text, status],
      )
    ).rows[0].id
  const open = page.getByRole('button', { name: 'Open response' })
  await page.setViewportSize({ width: 390, height: 844 })
  await query(
    `insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status)
    select gen_random_uuid(),$1,$2,5,'Volume fixture '||i,false,'pending' from generate_series(1,1500) i`,
    [location.id, device.id],
  )
  await page.goto(
    base + '?location=' + location.id + '&processing=pending&search=Volume+fixture&page=58&pageSize=25',
  )
  await page.getByText(/1451.1475 of 1500 responses/).waitFor()
  assert.equal(await open.count(), 25)
  const listUrl = page.url()
  const last = open.last()
  await last.scrollIntoViewIfNeeded()
  const scroll = () => page.locator('[data-part="center"]').evaluate((el) => el.scrollTop)
  // The browser may scroll a partially visible control again when activating it.
  // Compare against the viewport the owner actually leaves.
  await last.evaluate((button) =>
    button.addEventListener('click', () => {
      document.documentElement.dataset.inboxScrollAtOpen =
        String(button.closest('[data-part="center"]').scrollTop)
    }, { once: true }),
  )
  await last.click()
  const position = await page.evaluate(() => Number(document.documentElement.dataset.inboxScrollAtOpen))
  await panel.getByRole('button', { name: 'Close details' }).click()
  await page.waitForURL(listUrl)
  await page
    .waitForFunction(
      (top) => Math.abs(document.querySelector('[data-part="center"]').scrollTop - top) < 6,
      position,
      { timeout: 10000 },
    )
    .catch(async (e) => {
      throw new Error(
        e.message + ' expected scroll ' + position + ' actual ' + (await scroll()) + ' url ' + page.url(),
      )
    })
  await query("delete from tap_feedback where location_id=$1 and comment like 'Volume fixture %'", [
    location.id,
  ])
  const failed = await insert('Processing failure fixture', 1, 'failed')
  await page.goto(base + '?entry=' + failed)
  const retry = panel.getByRole('button', { name: 'Retry analysis' })
  await retry.waitFor()
  await retry.click()

  await panel
    .getByText('The comment is waiting for analysis.')
    .waitFor({ timeout: 12000 })
    .catch(async (error) => {
      throw new Error(
        error.message +
          ' ' +
          page.url() +
          ' ' +
          JSON.stringify(clientErrors) +
          ' ' +
          (await page.locator('body').innerText({ timeout: 2000 })).slice(-2000) +
          ' ' +
          JSON.stringify(
            (await query('select analysis_status from tap_feedback where id=$1', [failed])).rows,
          ),
      )
    })
  await query("update tap_feedback set next_attempt='infinity' where id=$1", [failed])
  const concern = 'The wait at reception was long.'
  const praise = 'The instructions were very clear.'
  const comment = concern + ' ' + praise
  await query(`insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status,themes)
    values(gen_random_uuid(),$1,$2,2,'The front desk wait was long.',false,'ready',$3)`,
    [location.id,device.id,JSON.stringify([{name:'Wait times',polarity:'concern',excerpt:'The front desk wait was long.'}])])
  const visitor = await browser.newContext({ javaScriptEnabled: false })
  const publicForm = await visitor.newPage()
  await publicForm.goto(origin + '/t/' + device.id)
  const encounter = await publicForm.locator('[name=encounter]').getAttribute('value')
  await publicForm.locator('label').filter({ hasText: /^3$/ }).click()
  await publicForm.getByLabel('Comment (optional)').fill(comment)
  await publicForm.getByRole('button', { name: 'Send feedback' }).click()
  assert.match(await publicForm.locator('body').innerText(), /feedback was received/)
  await visitor.close()
  await query('select tap_submit($1,$2,1,$3)', [device.id, encounter, 'Duplicate event'])
  const saved = (await query('select comment,rating from tap_feedback where id=$1', [encounter])).rows
  assert.deepEqual(saved, [{ comment, rating: 3 }])
  const tick = await page.request.get(origin + '/api/cron/pilot', {
    headers: { Authorization: 'Bearer ' + cron },
  })
  assert.equal(tick.status(), 200)
  assert.equal(
    (await query('select analysis_summary from tap_feedback where id=$1', [encounter])).rows[0]
      .analysis_summary,
    'The customer reported a long wait and clear instructions.',
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  async function shot(name) {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({
      path: output + '/' + name + '.png',
      caret: 'initial',
      style:
        'nextjs-portal{display:none!important}body::after{content:"Synthetic test workspace";position:fixed;bottom:5px;right:8px;font:11px system-ui;background:white;color:#343833;padding:3px 7px;z-index:99999}',
    })
  }
  await page.goto(base + '?location=' + location.id)
  await open.first().waitFor()
  await shot('feedback-directory-desktop')
  await open.first().click()
  await panel.getByRole('heading', { name: 'Reported strengths' }).waitFor()
  assert.equal(await panel.locator('blockquote').innerText(), comment)
  assert.equal(await panel.locator('q').count(), 2)
  await checkAccessibility(page, 'Open feedback details')
  await shot('feedback-details-desktop')
  await panel.getByRole('button', { name: 'Mark reviewed' }).click()
  await panel.getByRole('button', { name: 'Mark to review' }).waitFor()
  assert.match(
    await panel.getByRole('link', { name: /View recurring issue/ }).getAttribute('href'),
      /pattern=[a-f0-9]{32}/,
  )
  await panel.getByText('Correct topics', { exact: true }).click()
  await panel.getByLabel('Praise topics, separated by commas').fill('Communication, Handoff')
  await panel.getByRole('button', { name: 'Save correction' }).click()
  await panel.getByText('Handoff', { exact: true }).waitFor()
  await panel.getByRole('link', { name: /Investigate with Replova AI/ }).click()
  assert.match(
    await page.getByRole('link', { name: 'View linked feedback' }).getAttribute('href'),
    new RegExp(encounter),
  )
  const inboxUrl = base + '?location=' + location.id + '&selected=' + encounter
  await page.getByRole('button', { name: 'Send question' }).click()
  await page.getByText('What needs attention', { exact: true }).first().waitFor()
  await page.getByRole('button', { name: 'Stop answer' }).waitFor({ state: 'hidden' })
  const evidence = (
    await query(
      `select t.evidence from assistant_turns t join assistant_conversations c on c.id=t.conversation_id
    where c.feedback_id=$1 and t.status='complete'`,
      [encounter],
    )
  ).rows[0]?.evidence
  assert.ok(evidence?.sources.some((s) => s.kind === 'Feedback' && s.href.includes(encounter)))
  await page.goto(inboxUrl)
  await panel.getByRole('heading', { name: 'Reported concerns' }).waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await panel.scrollIntoViewIfNeeded()
  await page.evaluate(() => document.querySelector('#submission-detail').scrollIntoView())
  await shot('feedback-details-mobile')
  await checkAccessibility(page, 'Mobile submission details')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  await panel.getByRole('button', { name: 'Close details' }).click()
  await open.first().waitFor()
  await page.getByRole('searchbox').fill('reception was long')
  await page.getByRole('button', { name: 'Search feedback' }).click()
  await page.waitForURL((u) => u.searchParams.has('search'))
  await page.getByText('Additional filters', { exact: true }).click()
  await page.getByRole('button', { name: 'Sentiment', exact: true }).click()
  await page.getByRole('button', { name: 'Mixed', exact: true }).click()
  await page.waitForURL((u) => u.searchParams.get('sentiment') === 'mixed')
  assert.equal(await open.count(), 1)
  const filtered = page.url()
  await open.click()
  await panel.getByRole('button', { name: 'Close details' }).click()
  await page.waitForURL(filtered)
  await shot('feedback-directory-mobile')
  await page.goto(inboxUrl)
  await panel.getByRole('button', { name: 'Create corrective plan' }).click()
  await page.waitForURL((u) => u.pathname === '/dashboard/playbooks' && u.searchParams.has('plan'))
  const planId = new URL(page.url()).searchParams.get('plan')
  assert.ok(
    (
      await query(
        "select 1 from issue_playbooks where id=$1 and location_id=$2 and snapshot->'evidence' @> $3::jsonb",
        [planId, location.id, JSON.stringify([{ id: encounter }])],
      )
    ).rowCount,
  )
  await page.goto(inboxUrl)
  assert.match(
    await panel
      .getByRole('link', { name: /View plan/ })
      .first()
      .getAttribute('href'),
    new RegExp(planId),
  )
  const csv = await page.request.get(
    origin +
      '/api/dashboard/feedback/export?' +
      new URLSearchParams({
        location: location.id,
        topic: 'Handoff',
        issue: 'wait-times',
        sentiment: 'mixed',
        processing: 'ready',
        review: 'reviewed',
        source: device.id,
        rating: '3',
      }),
  )
  const csvText = await csv.text()
  assert.equal(csvText.trim().split('\r\n').length, 2)
  assert.ok(csvText.includes(comment))
  const past = await page.request.get(
    origin +
      '/api/dashboard/feedback/export?' +
      new URLSearchParams({
        location: location.id,
        start: '2001-01-01',
        end: '2001-01-31',
        source: device.id,
        search: concern,
      }),
  )
  assert.equal(past.status(), 200)
  assert.equal((await past.text()).trim().split('\r\n').length, 1)
  const ratingOnly = await insert('', 4, 'ready')
  const legacy = (await query('insert into tap_placards(location_id) values($1) returning id', [location.id]))
    .rows[0].id
  await query('update tap_feedback set placard_id=$2 where id=$1', [ratingOnly, legacy])
  await page.goto(base + '?entry=' + ratingOnly)
  await panel.getByText('No written comment.').waitFor()
  await panel.getByText('Device unavailable', { exact: true }).waitFor()
  const long = 'Detailed account. '.repeat(111)
  const longId = await insert(long, 2, 'pending')
  await page.goto(base + '?entry=' + longId)
  assert.equal(await panel.locator('blockquote').textContent(), long)
  const other = await browser.newContext()
  await other.addCookies([
    {
      name: 'sb-127-auth-token',
      value: 'base64-' + Buffer.from(JSON.stringify(secondSession)).toString('base64url'),
      url: origin,
    },
  ])
  const outsider = await other.newPage()
  await outsider.goto(base + '?location=all&entry=' + encounter)
  await outsider.getByText('No customer responses match these filters.').waitFor()
  const denied = await other.request.get(origin + '/api/dashboard/feedback/export?location=' + location.id)
  assert.equal(denied.status(), 404)
  assert.deepEqual(clientErrors, [])
  await other.close()
  console.log(
    'PASS anonymous device submission and duplicate delivery, mixed observations, saved summary, correction, review, recurring issue and assistant links, failure retry, rating-only and long text, combined filtered export, deep pagination across 1500 matching rows, foreign workspace isolation, accessibility and mobile layouts.',
  )
}
