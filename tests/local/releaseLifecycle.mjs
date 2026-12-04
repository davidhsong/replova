import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'

export async function checkLifecycle({
  page,
  browser,
  client,
  origin,
  location,
  device,
  workspace,
  session,
  secondSession,
  cron,
  output,
  procedure,
}) {
  const site = location.id,
    actor = session.user.id
  const query = async (sql, args) => (await client.query(sql, args)).rows
  const capture = (name) =>
    page.screenshot({
      path: output + '/lifecycle-' + name + '.jpg',
      type: 'jpeg',
      quality: 82,
      style:
        'body::after,dialog[open]::after{content:"Synthetic test workspace";position:fixed;bottom:6px;right:8px;padding:3px 7px;background:white;color:#333;font:11px system-ui;z-index:99999;pointer-events:none}',
    })
  const guest = await browser.newContext({ javaScriptEnabled: false })
  const visitor = await guest.newPage()
  const tick = async () =>
    assert.equal(
      (
        await page.request.get(origin + '/api/cron/pilot', { headers: { authorization: 'Bearer ' + cron } })
      ).status(),
      200,
    )
  const submit = async (comment, rating, prefix = '') => {
    await visitor.goto(origin + prefix + '/t/' + device.id)
    const id = await visitor.locator('[name=encounter]').inputValue()
    await visitor.locator('input[name=rating][value="' + rating + '"]').check({ force: true })
    await visitor.getByLabel('Comment (optional)').fill(comment)
    await visitor.getByRole('button', { name: 'Send feedback' }).click()
    assert.match(await visitor.locator('body').innerText(), /feedback was received/)
    return id
  }
  try {
    const ids = []
    for (let i = 0; i < 3; i++) ids.push(await submit('Pickup was delayed.', 2, i === 1 ? '/reception' : ''))
    await query("update tap_feedback set created_at=created_at-interval '2 days' where id=any($1::uuid[])", [
      ids,
    ])
    await tick()
    const originals = await query(
      'select id,analysis_status,comment from tap_feedback where location_id=$1 and id=any($2::uuid[])',
      [site, ids],
    )
    assert.equal(originals.length, 3)
    assert.ok(originals.every((r) => r.analysis_status === 'ready' && r.comment === 'Pickup was delayed.'))
    const [issue] = await query(
      "select pattern,count(*) n from recurring_observations(array[$1::uuid],current_date-13,current_date) where title='Pickup delays' group by pattern",
      [site],
    )
    assert.equal(+issue.n, 3)
    const title = 'Review pickup timing'
    const [book] = await query(
      "select playbook_create_procedure($1,$2,$3,'Approved synthetic instructions') id",
      [
        workspace.id,
        actor,
        {
          ...procedure,
          title,
          steps: ['Record promised and actual pickup times.'],
          objective: 'Verify reported pickup delays.',
          operating: { site, method: 'Create internal task' },
        },
      ],
    )
    await page.setViewportSize({ width: 1440, height: 900 })
    const detail = origin + '/dashboard/themes?location=' + site + '&pattern=' + issue.pattern + '&range=30'
    await page.goto(detail)
    await page.getByRole('button', { name: 'Investigate with Replova AI' }).click()
    await page.getByText('Confirmed observations', { exact: true }).first().waitFor({ timeout: 45000 })
    const conversation = new URL(page.url()).searchParams.get('conversation')
    await capture('investigation')
    const [turn] = await query(
      "select t.evidence from assistant_turns t join assistant_conversations c on c.id=t.conversation_id where c.id=$1 and c.issue_pattern=$2 and t.status='complete'",
      [conversation, issue.pattern],
    )
    assert.ok(turn.evidence.sources.some((s) => s.sourceId === book.id && s.version === 1))
    assert.ok(turn.evidence.sources.some((s) => ids.includes(s.sourceId)))
    const source = turn.evidence.sources.find((s) => ids.includes(s.sourceId))
    const inspector =
      origin + '/api/dashboard/evidence?' + new URLSearchParams({ source: JSON.stringify(source.citation) })
    assert.equal((await page.request.get(inspector)).status(), 200)
    const other = await browser.newContext()
    try {
      await other.addCookies([
        {
          name: 'sb-127-auth-token',
          value: 'base64-' + Buffer.from(JSON.stringify(secondSession)).toString('base64url'),
          url: origin,
        },
      ])
      assert.equal((await other.request.get(inspector)).status(), 404)
    } finally {
      await other.close()
    }
    await page.goto(
      origin + '/dashboard/feedback?location=' + site + '&entry=' + source.sourceId + '&range=all',
    )
    await page.getByRole('button', { name: 'Inspect submission', exact: true }).first().click()
    const evidencePanel = page.getByRole('dialog', { name: 'Source inspection' })
    await evidencePanel.getByText('Pickup was delayed.', { exact: true }).first().waitFor()
    await capture('source')
    await page.keyboard.press('Escape')
    await evidencePanel.waitFor({ state: 'hidden' })
    await page.goto(detail)
    await page.getByRole('link', { name: 'Configure feedback workflow' }).click()
    await page
      .getByRole('combobox', { name: 'Approved playbook', exact: true })
      .selectOption(book.id, { timeout: 8000 })
      .catch(async (error) => {
        throw new Error(
          'Playbook selection failed. ' + (await page.locator('main').allInnerTexts()).join(' ').slice(-1400),
          { cause: error },
        )
      })
    await page.getByRole('button', { name: 'Review workflow' }).click()
    await page.getByRole('button', { name: 'Authorize workflow' }).click()
    await page.getByRole('button', { name: 'Check now' }).waitFor()
    await tick()
    const [run] = await query(
      'select a.* from corrective_actions a join workflow_runs r on a.id=r.id where a.location_id=$1 and a.pattern=$2',
      [site, issue.pattern],
    )
    assert.equal(run.stage, 'Awaiting approval')
    assert.equal(run.task_id, null)
    assert.deepEqual(
      run.sources
        .filter((s) => s.kind === 'Feedback')
        .map((s) => s.sourceId)
        .sort(),
      ids.sort(),
    )
    const action = origin + '/dashboard/corrective-actions?location=' + site + '&id=' + run.id
    await page.goto(action)
    await page.getByRole('button', { name: 'Approve proposal' }).scrollIntoViewIfNeeded()
    await capture('approval')
    await page.getByRole('button', { name: 'Approve proposal' }).click()
    await page
      .getByRole('button', { name: 'Create assigned task' })
      .waitFor({ timeout: 10000 })
      .catch(async (e) => {
        throw new Error('Approval state: ' + (await page.locator('body').innerText()).slice(-4500), {
          cause: e,
        })
      })
    await query('update workflow_rules set due_at=now() where id=$1', [run.origin.workflow])
    await tick()
    const [started] = await query('select stage,task_id from corrective_actions where id=$1', [run.id])
    assert.equal(started.stage, 'In progress')
    assert.ok(started.task_id)
    await page.goto(origin + '/dashboard/playbook?view=tasks')
    await page
      .getByRole('table', { name: 'Playbook tasks' })
      .getByRole('button', { name: title, exact: true })
      .click()
    const taskEditor = page.getByRole('dialog')
    await taskEditor
      .getByRole('combobox', { name: 'Status', exact: true })
      .selectOption('done', { timeout: 12000 })
      .catch(async (error) => {
        await capture('task-editor')
        throw new Error(
          'Task editor did not expose the status control. ' +
            (await page.locator('body').innerText()).slice(-1800),
          { cause: error },
        )
      })
    await taskEditor.getByRole('button', { name: 'Save task' }).click()
    await taskEditor.waitFor({ state: 'hidden' })
    await page.goto(action)
    await page.getByLabel('Execution result').fill('Synthetic owner compared the pickup timestamps.')
    await page.getByRole('button', { name: 'Record completion' }).click()
    await page.getByText(/Owner approval · Approved · Revision 5/).waitFor()
    assert.equal(
      (await query('select stage from corrective_actions where id=$1', [run.id]))[0].stage,
      'Monitoring',
    )
    const followup = await submit('', 5)
    // Move earlier visits with the simulated clock so the follow-up sample stays independent.
    await query(
      "update tap_feedback set created_at=created_at-interval '16 days' where location_id=$1 and id<>$2",
      [site, followup],
    )
    // Advance the observation window only in this disposable fixture. Preserve the action and receipt IDs.
    await query(
      "update corrective_actions set started_at=started_at-interval '16 days',completed_at=completed_at-interval '15 days', baseline=baseline||jsonb_build_object('start',(baseline->>'start')::date-16,'end',(baseline->>'end')::date-16) where id=$1",
      [run.id],
    )
    await query("update tap_feedback set created_at=created_at-interval '1 day' where id=$1", [followup])
    await page.reload()
    await page
      .getByLabel('Interpretation and next steps')
      .fill('Limited sample; continue monitoring pickup reports.')
    await page.getByRole('button', { name: 'Save outcome review' }).click()
    await page.getByText(/Owner approval · Approved · Revision 6/).waitFor()
    const [finished] = await query('select stage,baseline,outcome from corrective_actions where id=$1', [
      run.id,
    ])
    assert.equal(finished.stage, 'Completed')
    assert.equal(finished.baseline.matches, 3)
    assert.equal(finished.outcome.total, 1)
    assert.equal(finished.outcome.matches, 0)
    await page.goto(origin + '/dashboard?location=' + site + '&range=30')
    const impact = page
      .locator('article')
      .filter({ has: page.getByRole('link', { name: new RegExp(title) }) })
      .filter({ hasText: 'Before execution' })
    await impact.getByText(/0 of 1 submissions/).waitFor()
    await impact.scrollIntoViewIfNeeded()
    await capture('outcome')
    assert.match(await impact.innerText(), /Limited sample/)
    await writeFile(
      output + '/lifecycle.json',
      JSON.stringify(
        {
          fixture: 'Synthetic Market Street',
          submissions: ids.length,
          issue: issue.pattern,
          retrievedPlaybookVersion: 1,
          action: run.id,
          task: started.task_id,
          baseline: finished.baseline,
          outcome: finished.outcome,
          stage: finished.stage,
          clock: 'Synthetic monitoring dates advanced in disposable database',
        },
        null,
        2,
      ),
    )
    console.log('Passed anonymous Tap to measured Command Center outcome.')
  } finally {
    await guest.close()
  }
}
