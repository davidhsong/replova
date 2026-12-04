import assert from 'node:assert/strict'
import { checkAccessibility } from './checkAccessibility.mjs'

export async function checkRecurringIssues({
  page,
  browser,
  origin,
  client,
  secondSession,
  location,
  workspace,
  session,
  device,
  output,
}) {
  page.setDefaultTimeout(60000)
  page.setDefaultNavigationTimeout(120000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const base = origin + '/dashboard/themes'
  const {
    rows: [other],
  } = await client.query(
    "insert into restaurants(workspace_id,owner_email,name,active,pilot_timezone) values($1,$2,'Union Square',true,'UTC') returning id",
    [workspace.id, session.user.email],
  )
  const {
    rows: [tap],
  } = await client.query("select tap_assign_device($1,null,'Service counter','Tap','Entrance','UTC') id", [
    other.id,
  ])
  async function report(site, deviceId, name, text, days) {
    await client.query(
      `insert into tap_feedback(id,location_id,placard_id,comment,rating,is_test,analysis_status,themes,created_at)
      values(gen_random_uuid(),$1,$2,$3,2,false,'ready',$4,now()-$5*interval '1 day')`,
      [site, deviceId, text, JSON.stringify([{ name, excerpt: text, polarity: 'concern' }]), days],
    )
  }
  for (let i = 0; i < 12; i++)
    await report(
      location.id,
      device.id,
      'Wait times',
      i % 2 ? 'I waited far too long for pickup.' : 'Collection took ages.',
      i % 7,
    )
  await report(other.id, tap.id, 'Wait times', 'The collection queue was slow.', 1)
  await report(other.id, tap.id, 'Wait times', 'Pickup was delayed.', 0)
  for (let i = 0; i < 4; i++)
    await report(
      location.id,
      device.id,
      'Billing',
      i % 2 ? 'I was charged twice.' : 'There was a duplicate charge.',
      i,
    )
  await report(location.id, device.id, 'Wait times', 'Delivery was late.', 2)
  await client.query(
    `insert into tap_feedback(id,location_id,placard_id,comment,rating,is_test,analysis_status,created_at)
    select gen_random_uuid(),$1,$2,'',4,false,'ready',now()-(31+i%27)*interval '1 day' from generate_series(1,200) i`,
    [location.id, device.id],
  )
  const directory = base + '?location=all&range=30'
  async function shot(name) {
    await page.getByText('Loading workspace…', { exact: true }).waitFor({ state: 'hidden' })
    await page.evaluate(() => document.fonts.ready)
    await page.locator('[data-part="center"]').evaluate((el) => el.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({
      path: output + '/' + name + '.png',
      caret: 'initial',
      style:
        'nextjs-portal{display:none!important}body::after{content:"Synthetic test workspace";position:fixed;bottom:5px;right:8px;font:11px system-ui;background:white;color:#343833;padding:3px 7px;z-index:99999}',
    })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(directory)
  const pickup = page
    .getByRole('row')
    .filter({ hasText: 'Pickup delays' })
    .filter({ hasText: 'Market Street' })
  await pickup.waitFor()
  assert.ok((await pickup.innerText()).includes('Rising'))
  assert.ok(
    (
      await page
        .getByRole('row')
        .filter({ hasText: 'Union Square' })
        .filter({ hasText: 'Pickup delays' })
        .innerText()
    ).includes('Limited sample'),
  )
  assert.equal(await page.getByRole('link', { name: 'Pickup delays', exact: true }).count(), 2)
  assert.equal(await page.getByRole('link', { name: 'Late deliveries', exact: true }).count(), 0)
  await shot('issue-directory-desktop')
  await checkAccessibility(page, 'Issue directory')
  await page.getByRole('searchbox', { name: 'Search issues' }).fill('duplicate')
  await page.getByRole('button', { name: 'Apply', exact: true }).click()
  await page.waitForURL((u) => u.searchParams.get('search') === 'duplicate')
  assert.equal(await page.getByRole('link', { name: 'Pickup delays', exact: true }).count(), 0)
  await page.goto(directory)
  await pickup.getByRole('link', { name: 'Pickup delays', exact: true }).click()
  await page.getByRole('heading', { name: 'Reporting frequency' }).waitFor()
  const detail = page.url(),
    pattern = new URL(detail).searchParams.get('pattern')
  await page.getByText('12 submissions', { exact: true }).waitFor()
  const cohortLabel = await page.getByText(/12 of \d+ first-party submissions/).first().innerText()
  const cohortSize = Number(cohortLabel.match(/12 of (\d+)/)[1])
  await page.getByText('No matching approved guidance was found for this issue.').waitFor()
  await checkAccessibility(page, 'Issue details')
  await shot('issue-detail-desktop')
  await page.getByRole('link', { name: 'Next', exact: true }).click()
  await page.waitForURL((u) => u.searchParams.get('evidencePage') === '2')
  assert.equal(await page.getByRole('link', { name: 'Open original' }).count(), 2)
  await page.getByRole('link', { name: 'Open original' }).first().click()
  await page.getByRole('heading', { name: 'Original feedback' }).waitFor()
  await page.getByRole('link', { name: /View recurring issue · Pickup delays/ }).click()
  await client.query(
    `insert into playbook_roles(workspace_id,name,responsibilities) values($1,'Pickup coordinator','Checks pickup timing and communicates delays.')`,
    [workspace.id],
  )
  await client.query('select playbook_create_procedure($1,$2,$3::jsonb,$4)', [
    workspace.id,
    session.user.id,
    JSON.stringify({
      title: 'Pickup timing',
      category: 'Service Delivery',
      status: 'active',
      description: 'Record collection delays.',
      objective: 'Give accurate pickup estimates.',
      steps: ['Record the promised pickup time.', 'Review collection times at closing.'],
      responsible_role_id: null,
      assigned_person_id: null,
    }),
    'Synthetic issue investigation coverage',
  ])
  await page.getByRole('button', { name: 'Investigate with Replova AI' }).click()
  await page.waitForURL((u) => u.pathname === '/dashboard/assistant' && u.searchParams.has('conversation'))
  for(const section of ['Confirmed observations','Supported contributing factors','Unverified hypotheses','Missing information','Recommended next steps']){
    await page.getByText(section,{exact:true}).first().waitFor()
  }
  await page.getByRole('button', { name: 'Details', exact: true }).click()
  await page
    .getByLabel('Investigation details', { exact: true })
    .locator('summary')
    .filter({ hasText: 'Pickup timing' })
    .first()
    .waitFor()
  await shot('issue-investigation-desktop')
  const { rows: turns } = await client.query(
    `select evidence from assistant_turns t join assistant_conversations c on c.id=t.conversation_id
    where c.issue_pattern=$1 and c.location_id=$2 and t.status='complete'`,
    [pattern, location.id],
  )
  assert.equal(turns.length, 1)
  assert.equal(turns[0].evidence.metrics.find((m) => m.label === 'All first-party submissions').current, cohortSize)
  assert.ok(turns[0].evidence.sources.some((s) => s.kind === 'Procedure' && s.sourceId && s.version))
  assert.ok(turns[0].evidence.sources.some((s) => s.kind === 'Team' && s.label === 'Pickup coordinator'))
  assert.ok(
    turns[0].evidence.sources
      .filter((s) => s.kind === 'Feedback')
      .every((s) => /collect|pickup/i.test(s.passage)),
  )
  await page.goto(detail)
  await page.getByText('Review corrective action', { exact: true }).click()
  await page.getByRole('button', { name: 'Approve and link playbook' }).click()
  await page.getByRole('strong').filter({ hasText: 'Action in progress' }).first().waitFor()
  const {
    rows: [event],
  } = await client.query(
    "select plan_id,evidence from recurring_issue_events where location_id=$1 and pattern=$2 and stage='Action in progress'",
    [location.id, pattern],
  )
  assert.ok(event.plan_id)
  assert.equal(event.evidence.length, 12)
  await page.getByRole('button', { name: 'Start monitoring' }).click()
  await page.getByText('Review resolution', { exact: true }).waitFor()
  await page.getByRole('link', { name: 'Saved evidence', exact: true }).first().click()
  await page.getByRole('heading', { name: 'Saved evidence', exact: true }).waitFor()
  assert.equal(
    await page
      .locator('#saved-observations')
      .getByRole('link', { name: /Open original/ })
      .count(),
    10,
  )
  await page.goto(origin + '/dashboard/playbooks?location=' + location.id + '&plan=' + event.plan_id)
  await page.getByRole('heading', { name: 'Linked recurring issues' }).waitFor()
  await page.getByRole('link', { name: 'Pickup delays →', exact: true }).click()
  await page.getByRole('heading', { name: 'Reporting frequency' }).waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(detail)
  await page.getByText('Review resolution', { exact: true }).waitFor()
  await shot('issue-detail-mobile')
  await checkAccessibility(page, 'Mobile issue')
  await page.goto(directory)
  await pickup.waitFor()
  await shot('issue-directory-mobile')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  const foreign = await browser.newContext()
  await foreign.addCookies([
    {
      name: 'sb-127-auth-token',
      value: 'base64-' + Buffer.from(JSON.stringify(secondSession)).toString('base64url'),
      url: origin,
    },
  ])
  const outsider = await foreign.newPage()
  await outsider.goto(detail)
  await outsider.getByText('Error 404', { exact: true }).waitFor()
  assert.equal(await outsider.getByRole('heading', { name: 'Reporting frequency' }).count(), 0)
  assert.ok(!(await outsider.locator('body').innerText()).includes('Collection took ages.'))
  await foreign.close()
  assert.deepEqual(errors, [])
  console.log(
    'PASS scoped pattern directory, same-category isolation, cross-location patterns, search, paged original evidence, grounded investigation, category playbook approval, monitoring, foreign access, desktop and mobile accessibility.',
  )
}
