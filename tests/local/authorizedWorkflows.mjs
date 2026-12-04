import assert from 'node:assert/strict'
import { checkAccessibility } from './checkAccessibility.mjs'

export async function checkWorkflows({
  page,
  client,
  origin,
  location,
  workspace,
  session,
  output,
  cron,
  newClient,
  procedure,
}) {
  const snapshot = {
    ...procedure,
    title: 'Review reception handoffs',
    operating: { site: location.id, method: 'Create internal task' },
  }
  await client.query('select playbook_create_procedure($1,$2,$3,$4)', [
    workspace.id,
    session.user.id,
    JSON.stringify(snapshot),
    'Approved synthetic fixture',
  ])
  const root = origin + '/dashboard/workflows?location=' + location.id
  async function capture(name) {
    await page.evaluate(() => document.fonts.ready)
    const viewport = page.viewportSize()
    const height = await page.locator('[data-part=center]').evaluate((el) => {
      el.scrollTop = 0
      return Math.max(innerHeight, el.scrollHeight + innerHeight - el.clientHeight)
    })
    await page.setViewportSize({ ...viewport, height })
    await page.screenshot({
      path: output + '/synthetic-workflow-' + name + '.png',
      fullPage: true,
      style:
        'nextjs-portal{display:none!important}body::after{content:"Synthetic test workspace";position:fixed;bottom:5px;right:8px;font:11px system-ui;background:white;color:#343833;padding:3px 7px;z-index:99999}',
    })
    await page.setViewportSize(viewport)
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(root)
  await page.getByRole('link', { name: 'Configure workflow' }).click()
  await page.getByRole('combobox', { name: 'Recurring issue', exact: true }).selectOption({ index: 0 })
  await page.getByRole('button', { name: 'Review workflow' }).click()
  await page.getByRole('button', { name: 'Authorize workflow' }).click()
  await page
    .waitForURL((url) => url.searchParams.has('notice'), { timeout: 15000 })
    .catch(async (err) => {
      throw new Error(
        'Activation did not return a decision. ' + (await page.locator('body').innerText()).slice(-1500),
        { cause: err },
      )
    })
  assert.equal(new URL(page.url()).searchParams.get('notice'), 'Workflow authorized.')
  await page.getByRole('button', { name: 'Check now' }).click()
  const view = page.getByRole('link', { name: 'Awaiting approval · View execution' })
  await view.waitFor()
  const {
    rows: [run],
  } = await client.query('select * from workflow_runs')
  assert.ok(run)
  const taskCount = async () =>
    Number(
      (await client.query('select count(*) n from playbook_tasks where workspace_id=$1', [workspace.id]))
        .rows[0].n,
    )
  assert.equal(await taskCount(), 0)
  await view.click()
  await page.getByRole('link', { name: 'Review proposal' }).click()
  await page.getByRole('button', { name: 'Approve proposal' }).click()
  await page.getByRole('button', { name: 'Create assigned task' }).waitFor()
  await client.query('update workflow_rules set due_at=now() where id=$1', [run.rule_id])
  const second = newClient()
  await second.connect()
  let repeat
  try {
    await second.query('begin')
    assert.equal((await second.query('select advance_workflow() result')).rows[0].result, 'In progress')
    repeat = client.query('select advance_workflow($1,$2,1) result', [run.rule_id, session.user.id])
    const cronResponse = await page.request.get(origin + '/api/cron/pilot', {
      headers: { authorization: 'Bearer ' + cron },
    })
    assert.equal(cronResponse.status(), 200)
    assert.equal((await cronResponse.json()).workflowsChecked, 0)
    await second.query('commit')
    assert.equal((await repeat).rows[0].result, 'In progress')
  } finally {
    await second.query('rollback')
    await repeat
    await second.end()
  }
  assert.equal(await taskCount(), 1)
  const {
    rows: [totals],
  } = await client.query(
    "select (select count(*) from workflow_runs) runs,(select count(*) from workflow_inputs) inputs,(select count(*) from corrective_action_events where operation='start' and executor='workflow') starts",
  )
  assert.deepEqual([+totals.runs, +totals.inputs, +totals.starts], [1, 3, 1])
  await page.goto(root + '&run=' + run.id)
  await page.getByRole('heading', { name: 'In progress' }).waitFor()
  await page.getByRole('heading', { name: 'Supporting evidence' }).waitFor()
  await checkAccessibility(page, 'Workflow execution')
  await capture('execution')
  await page.locator('summary').filter({ hasText: 'Feedback ·' }).first().click()
  await page.getByRole('button', { name: 'Inspect source' }).first().click()
  await page
    .getByRole('dialog')
    .getByRole('link', { name: /original/i })
    .waitFor()
  await page.goto(origin + '/dashboard/agents/workflows')
  await page.getByText(snapshot.title, { exact: false }).first().waitFor()
  await page.goto(root)
  await page.getByRole('link', { name: snapshot.title, exact: true }).waitFor()
  await checkAccessibility(page, 'Workflow directory')
  await capture('directory')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(root + '&rule=' + run.rule_id)
  await page.getByRole('button', { name: 'Pause workflow' }).click()
  await page.getByText('Workflow paused.', { exact: true }).waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  await capture('mobile')
  console.log(
    'Passed synthetic workflow configuration, individual approval, competing workers, single task output, trace and pause.',
  )
}
