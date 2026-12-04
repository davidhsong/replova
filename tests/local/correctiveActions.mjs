import assert from 'node:assert/strict'
import { checkAccessibility } from './checkAccessibility.mjs'

export async function checkCorrectiveActions({ page, origin, location, output, client, workspace, session }) {
  page.setDefaultTimeout(60000)
  await page.setViewportSize({ width: 1440, height: 900 })
  const path = origin + '/dashboard/corrective-actions'
  async function capture(name) {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({
      path: output + '/' + name + '.png',
      style:
        'nextjs-portal{display:none!important}body::after{content:"Synthetic test workspace";position:fixed;bottom:5px;right:8px;font:11px system-ui;background:white;color:#343833;padding:3px 7px;z-index:99999}',
    })
  }
  await page.goto(origin + '/dashboard/themes?range=30&location=' + location.id)
  await page.getByRole('link', { name: 'Delays getting assistance', exact: true }).first().click()
  await page.getByRole('link', { name: 'Draft corrective action', exact: true }).click()
  await page.getByRole('heading', { name: 'Draft proposal' }).waitFor()
  await page.getByLabel('Action title', { exact: true }).fill('Review the service handoff')
  await page.getByLabel('Execution method').selectOption('Create internal task')
  await page.getByRole('button', { name: 'Save draft', exact: true }).click()
  await page.getByRole('heading', { name: 'Review the service handoff' }).waitFor()
  assert.ok(await page.getByText(/Feedback · /).count())
  await page.getByRole('button', { name: 'Submit for approval' }).click()
  await page.getByRole('button', { name: 'Approve proposal' }).click()
  await page.getByRole('button', { name: 'Create assigned task' }).click()
  await page.getByText(/Internal task · Review the service handoff/).waitFor()
  const id = new URL(page.url()).searchParams.get('id')
  const row = (await client.query('select origin,task_id,sources from corrective_actions where id=$1', [id]))
    .rows[0]
  assert.equal(row.origin.kind, 'Recurring issue')
  assert.ok(row.task_id && row.sources.some((s) => s.kind === 'Feedback' && s.sourceId))
  await checkAccessibility(page, 'Corrective action detail')
  await capture('action-detail')
  await client.query("update playbook_tasks set status='done' where id=$1", [row.task_id])
  await page.reload()
  await page.getByLabel('Execution result').fill('The handoff review was recorded by the owner.')
  await page.getByRole('button', { name: 'Record completion' }).click()
  await page.getByText(/Owner approval · Approved · Revision 5/).waitFor()
  const p = (
    await client.query(
      "select id,current_version from playbook_procedures where workspace_id=$1 and status='active' limit 1",
      [workspace.id],
    )
  ).rows[0]
  await page.goto(
    origin + '/dashboard/knowledge/procedure?procedure=' + p.id + '&version=' + p.current_version,
  )
  await page.getByRole('link', { name: 'Draft corrective action' }).click()
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByRole('button', { name: 'Submit for approval' }).click()
  await page.getByRole('button', { name: 'Approve proposal' }).waitFor()
  const thread = (
    await client.query(
      "insert into assistant_conversations(workspace_id,user_id,location_id,location_ids,title,start_day,end_day,focus) values($1,$2,$3,array[$3::uuid],'Review the handoff',current_date-14,current_date,'auto') returning id",
      [workspace.id, session.user.id, location.id],
    )
  ).rows[0].id
  const turn = (
    await client.query(
      "insert into assistant_turns(id,lease,conversation_id,question,status,answer,evidence) values(gen_random_uuid(),gen_random_uuid(),$1,'What happened?','complete','Review customer feedback.','{}') returning id",
      [thread],
    )
  ).rows[0].id
  await page.goto(origin + '/dashboard/assistant?conversation=' + thread)
  await page.getByRole('button', { name: 'Details', exact: true }).click()
  await page.getByRole('link', { name: /Draft corrective action/ }).click()
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByRole('button', { name: 'Submit for approval' }).waitFor()
  const fromTurn = (
    await client.query('select origin from corrective_actions where id=$1', [
      new URL(page.url()).searchParams.get('id'),
    ])
  ).rows[0].origin
  assert.equal(fromTurn.turn, turn)
  await page.goto(path + '?location=' + location.id + '&new=1')
  await page.getByLabel('Action title', { exact: true }).fill('Check reception handoff records')
  await page.getByLabel('Problem to address').fill('Customer handoff')
  await page
    .getByLabel('Proposed improvement and execution steps')
    .fill('Review recorded handoffs with the owner and document the missed step.')
  await page.getByLabel('Expected impact').fill('More consistent handoffs.')
  await page.getByLabel('Success criteria').fill('The owner records the result of a follow-up observation.')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByRole('button', { name: 'Submit for approval' }).click()
  await page.getByLabel('Changes needed').fill('Specify which handoff will be observed.')
  await page.getByRole('button', { name: 'Request changes' }).click()
  await page.getByText(/Owner approval · Changes requested/).waitFor()
  await page.goto(path + '?location=' + location.id)
  await page.getByRole('link', { name: 'Review the service handoff' }).waitFor()
  await checkAccessibility(page, 'Corrective action register')
  await capture('action-register')
  await page.getByLabel('Action queue').selectOption('Monitoring')
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await page.getByText('1 action', { exact: true }).waitFor()
  const plan = (
    await client.query(
      'select id from issue_playbooks where location_id=$1 and not is_test and archived_at is null order by created_at limit 1',
      [location.id],
    )
  ).rows[0].id
  await page.goto(origin + '/dashboard/playbooks?location=' + location.id + '&plan=' + plan)
  await page.getByRole('link', { name: 'Draft corrective action', exact: true }).click()
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByRole('button', { name: 'Cancel unexecuted action' }).click()
  await page.getByText(/Owner approval · Canceled/).waitFor()
  const saved = (
    await client.query('select origin,stage from corrective_actions where id=$1', [
      new URL(page.url()).searchParams.get('id'),
    ])
  ).rows[0]
  assert.equal(saved.origin.plan, plan)
  assert.equal(saved.stage, 'Canceled')
  console.log(
    'PASS issue, procedure, Playbook, manual and assistant intake, source inspection, approval, cancellation and changes requested, internal task creation, monitoring, queue filtering and accessibility.',
  )
}
