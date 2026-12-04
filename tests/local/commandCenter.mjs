import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { checkAccessibility } from './checkAccessibility.mjs'

export async function checkCommandCenter({
  page,
  client,
  origin,
  location,
  workspace,
  session,
  output,
  workflow,
}) {
  await client.query("update business_workspaces set name='Synthetic operations workspace' where id=$1", [
    workspace.id,
  ])
  const site = location.id,
    actor = session.user.id
  const proposal = {
    title: 'Review reception coverage',
    problem: 'Repeated waits for assistance.',
    steps: 'Check the reception handoff procedure.',
    success: 'Track the share of wait reports.',
    impact: 'More consistent handoffs.',
    method: 'Human task',
    priority: 'Normal',
    days: 7,
  }
  const approval = randomUUID()
  await client.query("select corrective_change($1,$2,$3,0,'create',$4,$5)", [
    approval,
    site,
    actor,
    proposal,
    { kind: 'Manual' },
  ])
  await client.query("select corrective_change($1,$2,$3,1,'submit')", [approval, site, actor])
  const pattern = (
    await client.query(
      "select pattern from recurring_observations(array[$1::uuid],current_date-14,current_date) where title='Delays getting assistance' limit 1",
      [site],
    )
  ).rows[0].pattern
  const measured = randomUUID()
  await client.query(
    `insert into corrective_actions(id,location_id,origin,sources,pattern,proposal,stage,revision,started_at,completed_at,baseline,outcome)
    values($1,$2,'{"kind":"Recurring issue"}','[]',$3,$4,'Completed',6,current_date-8,current_date-8,
      corrective_sample($2,$3,current_date-15,current_date-9),corrective_sample($2,$3,current_date-7,current_date-1))`,
    [measured, site, pattern, { ...proposal, title: 'Clarify the reception handoff' }],
  )
  await client.query(
    "insert into corrective_action_events(action_id,actor,revision,operation,stage,note,proposal) select id,$2,revision,'review outcome',stage,'Synthetic monitoring review',proposal from corrective_actions where id=$1",
    [measured, actor],
  )
  await client.query('insert into issue_activity(run_id,revision,detail) values($1,99,$2)', [
    workflow.id,
    { action: 'verify', status: 'Owner verified the fix' },
  ])
  const conversation = (
    await client.query(
      "insert into assistant_conversations(workspace_id,user_id,title,location_ids,location_id,start_day,end_day,focus) values($1,$2,'Review service delays',array[$3::uuid],$3,current_date-6,current_date,'feedback') returning id",
      [workspace.id, actor, site],
    )
  ).rows[0].id
  await client.query(
    "insert into assistant_turns(id,conversation_id,question,status,answer,lease) values(gen_random_uuid(),$1,'Review service delays','complete','Synthetic review of reported delays.',gen_random_uuid())",
    [conversation],
  )
  const pageUrl = origin + '/dashboard?location=' + site + '&range=7'
  await page.goto(pageUrl, { waitUntil: 'networkidle' })
  const main = page.locator('main')
  assert.match(await main.innerText(), /1 awaiting approval/)
  assert.match(await main.innerText(), /Clarify the reception handoff/)
  for (const [name, width, height] of [
    ['desktop', 1440, 900],
    ['mobile', 390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => document.fonts.ready)
    await checkAccessibility(page, 'Command center ' + name)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    await main.getByRole('button',{name:'Hide graph',exact:true}).click()
    await main.getByRole('button',{name:'Show graph',exact:true}).click()
    const line=main.getByRole('button',{name:'4–5 stars',exact:true})
    await line.click()
    assert.equal(await line.getAttribute('aria-pressed'),'false')
    await main.getByRole('button',{name:'Show all lines',exact:true}).click()
    await page.evaluate(()=>{document.querySelector('[data-part=center]').scrollTop=0; window.scrollTo(0,0)})
    const frame = page.locator('[data-part=center]')
    const fullHeight = await frame.evaluate((el) =>
      Math.max(innerHeight, el.scrollHeight + innerHeight - el.clientHeight),
    )
    await page.setViewportSize({ width, height: fullHeight })
    await page.screenshot({
      path: output + '/command-center-' + name + '.png',
      fullPage: true,
      style:
        'nextjs-portal{display:none!important} [data-view=overview]::after{content:"Synthetic test workspace";display:block;margin-top:12px;color:#585858;font:12px system-ui}',
    })
    await page.setViewportSize({ width, height })
  }
  await main.getByRole('button', { name: 'Inspect rating calculation' }).click()
  const panel = page.getByRole('dialog', { name: 'Source inspection' })
  await panel.getByText('Feedback ratings', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Open ask Replova AI' }).click()
  const ask = page.getByRole('link', { name: 'Open workspace ↗' })
  assert.ok((await ask.getAttribute('href')).includes(site))
  await page.getByRole('button',{ name:'Close Ask Replova',exact:true }).click()
  await main.getByRole('link', { name: 'Review reception coverage' }).click()
  await page.waitForURL('**/dashboard/corrective-actions?**')
  assert.equal(new URL(page.url()).searchParams.get('id'), approval)
  await page.goto(pageUrl)
  await main.getByRole('button', { name: 'Date range', exact: true }).click()
  await page.getByRole('button', { name: 'Last 30 days', exact: true }).click()
  await page.waitForURL('**range=30**')
  await page.goto(origin + '/dashboard')
  await page.waitForURL('**range=30**')
  assert.equal(new URL(page.url()).searchParams.get('location'), site)
  const other = (
    await client.query(
      "insert into restaurants(workspace_id,owner_email,name,active,pilot_timezone) values($1,$2,'Synthetic East',true,'UTC') returning id",
      [workspace.id, session.user.email],
    )
  ).rows[0].id
  // The location options refresh when the authenticated workspace is requested again.
  await page.reload()
  await main.getByRole('button', { name: 'Location', exact: true }).click()
  await page.getByRole('button', { name: 'Synthetic East', exact: true }).click()
  await main.getByText('No customer feedback in the selected period.', { exact: true }).waitFor()
  assert.equal(new URL(page.url()).searchParams.get('location'), other)
  assert.doesNotMatch(await main.innerText(), /Review reception coverage|Clarify the reception handoff/)
  const device=(await client.query("select tap_assign_device($1,null,'Test counter','Tap','Counter','UTC') id",[other])).rows[0].id
  await client.query("insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status) values(gen_random_uuid(),$1,$2,5,'',false,'ready')",[other,device])
  await page.reload()
  await main.getByText(/Limited comparison sample/).waitFor()
  await main.getByRole('button',{name:'Custom dates',exact:true}).click()
  await main.getByLabel('Start',{exact:true}).fill('2020-01-01')
  await main.getByLabel('End',{exact:true}).fill('2020-01-07')
  await main.getByRole('button',{name:'Apply dates'}).click()
  await main.getByText('No customer feedback in the selected period.',{exact:true}).waitFor()
  await client.query(
    'alter function command_center_operations(uuid,uuid,uuid,date,date) rename to command_center_fixture_offline',
  )
  try {
    await page.goto(pageUrl)
    await main.getByRole('alert').filter({ hasText: 'Operational records could not be loaded' }).waitFor()
    assert.match(await main.innerText(), /Average rating/)
  } finally {
    await client.query(
      'alter function command_center_fixture_offline(uuid,uuid,uuid,date,date) rename to command_center_operations',
    )
  }
  await main.getByRole('link', { name: 'Retry dashboard' }).click()
  await main.getByText('Clarify the reception handoff', { exact: false }).first().waitFor()
  console.log(
    'PASS desktop and mobile production pages, full screenshots, accessibility, approval and evidence drill-downs, range and site preferences, empty site, failed RPC and retry.',
  )
}
