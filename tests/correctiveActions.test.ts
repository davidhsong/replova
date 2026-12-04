import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabase } from './helpers/pilotDatabase'

test('owner-scoped corrective proposals preserve decisions, execution receipts and measured outcomes', async () => {
  const db = await createDatabase(66)
  try {
    const seed = await readFile('tests/sql/feedbackFlowDemo.sql', 'utf8')
    await db.exec(seed)
    await db.exec(seed.replaceAll('7170de00', '8270de00').replaceAll('flow-review@', 'other-flow@'))
    const location = '7170de00-69ce-4280-854c-ba19c7325401'
    const owner = location.replace('5401', '5001'),
      foreign = owner.replace('7170de00', '8270de00')
    const feedback = (days: number) =>
      db.query(
        `insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status,themes,created_at)
      values(gen_random_uuid(),$1,$2,2,'Pickup was delayed.',false,'ready','[{"name":"Wait times","excerpt":"Pickup was delayed.","polarity":"concern"}]',now()-$3*interval '1 day')`,
        [location, location.replace('5401', '5501'), days],
      )
    await feedback(2)
    await feedback(3)
    const pattern = (
      await db.query<{ pattern: string }>(
        "select pattern from recurring_observations(array[$1::uuid],current_date-7,current_date) where title='Pickup delays' limit 1",
        [location],
      )
    ).rows[0].pattern
    const draft = {
      title: 'Review pickup handoff',
      problem: 'Repeated pickup delays',
      steps: 'Check pickup timing at handoff.',
      impact: 'More consistent collection',
      success: 'Check the share of pickup complaints',
      days: 7,
      priority: 'Normal',
      method: 'Create internal task',
      person: '',
      due: '',
    }
    const origin = { kind: 'Recurring issue', pattern, label: 'Pickup delays' }
    let id = randomUUID()
    const change = (
      op: string,
      revision: number,
      options: { actor?: string; note?: string; proposal?: object; sources?: object[] } = {},
    ) =>
      db.query('select corrective_change($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb,$9)', [
        id,
        location,
        options.actor || owner,
        revision,
        op,
        JSON.stringify(options.proposal || draft),
        JSON.stringify(origin),
        JSON.stringify(options.sources || []),
        options.note || 'Verified at the counter',
      ])
    const current = async () =>
      (
        await db.query<{
          stage: string
          task_id: string
          started_at: string
          outcome: { total: number; matches: number }
          baseline: { total: number; matches: number }
        }>('select * from corrective_actions where id=$1', [id])
      ).rows[0]
    await assert.rejects(change('create', 0, { actor: foreign }))
    await assert.rejects(
      change('create', 0, { proposal: { ...draft, person: randomUUID() } }),
      /Assignee unavailable/,
    )
    await change('create', 0)
    await change('create', 0)
    await assert.rejects(change('start', 1), /Change unavailable/)
    await change('submit', 1)
    await change('request changes', 2)
    await change('edit', 3)
    await change('submit', 4)
    await change('approve', 5)
    await change('edit', 6, { proposal: { ...draft, title: 'Review revised handoff' } })
    await assert.rejects(change('start', 7), /Change unavailable/)
    await change('submit', 7)
    await change('approve', 8)
    await change('start', 9)
    await assert.rejects(change('start', 9), /Proposal changed/)
    const task = (await current()).task_id
    assert.ok(task)
    assert.equal((await current()).baseline.matches, 2)
    assert.ok(
      (await db.query<{ person_id: string }>('select person_id from playbook_tasks where id=$1', [task]))
        .rows[0].person_id,
    )
    await assert.rejects(change('cancel', 10), /Change unavailable/)
    await assert.rejects(change('complete', 10), /Task still open/)
    await change('block', 10)
    await change('resume', 11)
    await db.query("update playbook_tasks set status='done' where id=$1", [task])
    await change('complete', 12)
    assert.equal((await current()).stage, 'Monitoring')
    await assert.rejects(change('review outcome', 13), /Monitoring window open/)
    await db.query("update corrective_actions set completed_at=now()-interval '40 days' where id=$1", [id])
    await feedback(38)
    await change('review outcome', 13)
    assert.equal((await current()).stage, 'Completed')
    assert.equal((await current()).outcome.matches, 1)
    assert.equal(
      (await db.query('select revision from corrective_action_events where action_id=$1', [id])).rows.length,
      14,
    )
    for (const finish of ['cancel', 'reject']) {
      id = randomUUID()
      await change('create', 0)
      await change('submit', 1)
      await change(finish, 2)
      await assert.rejects(change('approve', 3))
    }
    id = randomUUID()
    await change('create', 0, { sources: [{ kind: 'Procedure', sourceId: randomUUID(), version: 1 }] })
    await change('submit', 1)
    await change('approve', 2)
    await change('start', 3)
    assert.equal((await current()).stage, 'Blocked')
    assert.equal((await current()).started_at, null)
    id = randomUUID()
    await change('create', 0)
    await change('submit', 1)
    await change('approve', 2)
    await db.exec('alter table playbook_tasks add constraint fixture_task_rejection check(false) not valid')
    await change('start', 3)
    assert.equal((await current()).stage, 'Blocked')
    assert.equal((await current()).task_id, null)
    await db.exec('set role authenticated')
    await assert.rejects(change('cancel', 4), /permission denied/)
    await assert.rejects(db.query('select * from corrective_action_events'), /permission denied/)
    await db.exec('reset role; set role service_role')
    await assert.rejects(db.query('delete from corrective_action_events'), /permission denied/)
  } finally {
    await db.close()
  }
})
