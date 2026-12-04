import assert from 'node:assert/strict'
import { checkAccessibility } from './checkAccessibility.mjs'

export async function checkSourceInspection({
  page,
  client,
  origin,
  location,
  workspace,
  session,
  output,
  browser,
  secondSession,
}) {
  const open = (name) => page.getByRole('button', { name, exact: true }).first().click()
  const modal = page.getByRole('dialog', { name: 'Source inspection' })
  const endpoint = (ref) =>
    origin + '/api/dashboard/evidence?' + new URLSearchParams({ source: JSON.stringify(ref) })
  const question = 'What are customers complaining about most?'
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(origin + '/dashboard/assistant?location=' + location.id)
  await open(question)
  await page.getByRole('button', { name: /View evidence|Review action proposal/ }).waitFor({ timeout: 45000 })
  await open('Source 2')
  await modal.getByRole('link', { name: 'Open original record ↗' }).waitFor()
  assert.match(await modal.innerText(), /Customer feedback|customer feedback/)
  assert.match(await modal.innerText(), /Rating|Submission date/)
  await checkAccessibility(page, 'Source inspection')
  await page.screenshot({
    path: output + '/source-inspection.png',
    style:
      'dialog::after{content:"Synthetic test workspace";display:block;margin-top:2rem;font:12px system-ui;color:#555}',
  })
  await page.keyboard.press('Escape')
  await modal.waitFor({ state: 'hidden' })
  const href = page.url()
  const turn = (
    await client.query('select id,answer,evidence from assistant_turns where conversation_id=$1', [
      new URL(href).searchParams.get('conversation'),
    ])
  ).rows[0]
  const ref = turn.evidence.sources.find((s) => s.kind === 'Feedback').citation
  const other = await browser.newContext()
  try {
    await other.addCookies([
      {
        name: 'sb-127-auth-token',
        value: 'base64-' + Buffer.from(JSON.stringify(secondSession)).toString('base64url'),
        url: origin,
      },
    ])
    assert.notEqual((await other.request.get(endpoint(ref), { maxRedirects: 0 })).status(), 200)
  } finally {
    await other.close()
  }
  await page.goto(origin + '/dashboard')
  await open('Inspect rating calculation')
  await modal.getByRole('link', { name: 'Open original record ↗' }).waitFor()
  assert.match(await modal.innerText(), /sum of rating points/)
  await page.keyboard.press('Escape')
  const add = async (id, v, body) =>
    (
      await client.query(
        "select save_operating_knowledge($1,$2,$3,$4,$5,'Synthetic inspection policy','inspection','Policy',$6,'Manual entry','Approved',current_date,null) id",
        [id, v, workspace.id, session.user.id, location.id, body],
      )
    ).rows[0].id
  const policy = await add(null, 0, 'Use the opening checklist.')
  await add(policy, 1, 'Use the revised opening checklist.')
  await page.goto(origin + '/dashboard/knowledge/' + policy + '?version=1')
  await open('Inspect document version')
  await modal.getByText('Use the opening checklist.', { exact: true }).waitFor()
  assert.ok(!(await modal.innerText()).includes('revised opening checklist'))
  await page.keyboard.press('Escape')
  const inspectPage = async (path, button, expected) => {
    await page.goto(origin + path)
    await open(button)
    await modal.getByRole('link', { name: 'Open original record ↗' }).waitFor()
    assert.match(await modal.innerText(), expected)
    await page.keyboard.press('Escape')
  }
  await inspectPage(
    '/dashboard/feedback?range=all&location=' + location.id + '&entry=' + ref.id,
    'Inspect submission',
    /Original submission/,
  )
  const procedure = (
    await client.query("select id from playbook_library where workspace_id=$1 and title='Customer handoff'", [
      workspace.id,
    ])
  ).rows[0].id
  await inspectPage(
    '/dashboard/playbooks?book=' + procedure,
    'Inspect version 1',
    /Introduce the next team member/,
  )
  await page.goto(
    origin + '/dashboard/corrective-actions?new=1&location=' + location.id + '&procedure=' + procedure,
  )
  await open('Save draft')
  await open('Inspect action revision')
  await modal.getByRole('link', { name: 'Open original record ↗' }).waitFor()
  assert.match(await modal.innerText(), /Draft/)
  await page.keyboard.press('Escape')
  await page.goto(origin + '/dashboard/agents/investigation')
  await page.locator('summary').filter({ hasText: question }).first().click()
  await open('Inspect run source')
  await modal.getByRole('link', { name: 'Open original record ↗' }).waitFor()
  assert.match(await modal.innerText(), /Historical AI assessment/)
  await page.keyboard.press('Escape')
  const issue = (
    await client.query(
      'select pattern from recurring_observations(array[$1::uuid],current_date-14,current_date) group by pattern having count(*)>=2 limit 1',
      [location.id],
    )
  ).rows[0]
  assert.ok(issue)
  await inspectPage(
    '/dashboard/themes?location=' + location.id + '&pattern=' + issue.pattern,
    'Inspect reporting frequency',
    /distinct supporting submissions/,
  )
  const workflow = (
    await client.query(
      'select id from issue_playbooks where location_id=$1 and category_id is null limit 1',
      [location.id],
    )
  ).rows[0]
  await client.query('insert into issue_activity(run_id,revision,detail) values($1,99,$2)', [
    workflow.id,
    JSON.stringify({ status: 'Synthetic owner review' }),
  ])
  await inspectPage(
    '/dashboard/playbooks/' + workflow.id + '?before=100',
    'Inspect execution record',
    /Synthetic owner review/,
  )
  await client.query(
    "insert into assistant_turns(id,conversation_id,question,status,answer,evidence,lease) values(gen_random_uuid(),$1,'Synthetic follow-up','complete','Private historical quote',$2,gen_random_uuid())",
    [new URL(href).searchParams.get('conversation'), JSON.stringify({ dependencies: [ref], sources: [] })],
  )
  await client.query('delete from tap_feedback where id=$1', [ref.id])
  assert.equal((await page.request.get(endpoint(ref))).status(), 404)
  await page.goto(href)
  await page
    .getByText(/Some supporting records are no longer accessible/)
    .first()
    .waitFor()
  assert.equal(await page.getByText('Private historical quote', { exact: true }).count(), 0)
  assert.equal(await page.getByRole('button', { name: 'Source 2', exact: true }).count(), 0)
  console.log(
    'PASS all nine workspace entry points, inline claim inspection, live calculation, versioned document, cross-owner denial, deletion redaction, keyboard dismissal and accessibility.',
  )
}
