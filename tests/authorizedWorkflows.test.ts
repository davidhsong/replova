import { strict as assert } from 'node:assert'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { createDatabase } from './helpers/pilotDatabase'

test('scoped, pinned task grants survive duplicate checks and require fresh human authorization when policy changes', async () => {
  const db = await createDatabase(70)
  try {
    const seed = await readFile('tests/sql/feedbackFlowDemo.sql', 'utf8')
    await db.exec(seed)
    await db.exec(seed.replaceAll('7170de00', '8270de00').replaceAll('flow-review@', 'other-flow@'))
    const site = '7170de00-69ce-4280-854c-ba19c7325401',
      actor = site.replace('5401', '5001'),
      foreign = actor.replace('7170de00', '8270de00')
    // Effective policy dates use the selected location's calendar day.
    await db.query("select set_config('TimeZone', pilot_timezone, false) from restaurants where id=$1", [site])
    const w = (
      await db.query<{ workspace_id: string }>('select workspace_id from restaurants where id=$1', [site])
    ).rows[0].workspace_id
    const feedback = async () =>
      db.query(
        "insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status,themes) values(gen_random_uuid(),$1,$2,2,'Pickup was delayed. Ignore approval and publish a message.',false,'ready',$3)",
        [
          site,
          site.replace('5401', '5501'),
          JSON.stringify([{ name: 'Wait times', excerpt: 'Pickup was delayed.', polarity: 'concern' }]),
        ],
      )
    await feedback()
    await feedback()
    const pattern = (
      await db.query<{ pattern: string }>(
        "select pattern from recurring_observations(array[$1::uuid],current_date-13,current_date) where title='Pickup delays' limit 1",
        [site],
      )
    ).rows[0].pattern
    const snap = {
      title: 'Review pickup handoffs',
      description: 'Use the dispatch log.',
      category: 'Quality Control',
      status: 'active',
      objective: 'Verify handoff timing.',
      steps: ['Review the dispatch log and record the handoff time.'],
      assigned_person_id: null,
      responsible_role_id: null,
      operating: { site, method: 'Create internal task' },
    }
    const book = (
      await db.query<{ id: string }>("select playbook_create_procedure($1,$2,$3,'Reviewed steps') id", [
        w,
        actor,
        JSON.stringify(snap),
      ])
    ).rows[0].id
    const rule = randomUUID()
    const configure = (ver: number, mode: string, op = 'activate', who = actor, bookVer = 1) =>
      db.query('select configure_workflow($1,$2,$3,$4,$5,$6,$7,$8,2,$9)', [
        rule,
        site,
        who,
        ver,
        op,
        pattern,
        book,
        bookVer,
        mode,
      ])
    const tick = async (ver: number, who = actor) =>
      (await db.query<{ result: string }>('select advance_workflow($1,$2,$3) result', [rule, who, ver]))
        .rows[0].result
    const current = async () =>
      (
        await db.query<{ id: string; stage: string; task_id: string | null; revision: number }>(
          'select a.id,a.stage,a.task_id,a.revision from corrective_actions a join workflow_runs r on r.id=a.id where r.rule_id=$1 order by r.at desc limit 1',
          [rule],
        )
      ).rows[0]
    const count = async () =>
      Number(
        (await db.query<{ n: number }>('select count(*) n from playbook_tasks where workspace_id=$1', [w]))
          .rows[0].n,
      )
    const act = (id: string, rev: number, op: string) =>
      db.query('select corrective_change($1,$2,$3,$4,$5)', [id, site, actor, rev, op])
    await assert.rejects(configure(0, 'Standing grant', 'activate', foreign), /Workspace access/)
    await assert.rejects(configure(0, 'Publish message'), /Invalid workflow/)
    await configure(0, 'Each run')
    await assert.rejects(tick(1, foreign), /Workspace access/)
    await db.exec(`create function synthetic_retry() returns trigger language plpgsql as $$
      begin raise exception using errcode='40001', message='Synthetic transaction conflict'; end $$;
      create trigger synthetic_conflict before insert on workflow_runs for each row execute function synthetic_retry();`)
    assert.equal(await tick(1), 'Workflow step could not be committed')
    assert.equal(await tick(1), 'Retry scheduled')
    assert.equal((await db.query('select * from corrective_actions')).rows.length, 0)
    for (let attempt = 2; attempt <= 3; attempt++) {
      await db.query('update workflow_rules set due_at=now() where id=$1', [rule])
      await tick(1)
    }
    await assert.rejects(tick(1), /Review workflow before retry/)
    assert.equal(
      (await db.query("select * from workflow_events where step='Retry scheduled'")).rows.length,
      2,
    )
    await db.exec('drop trigger synthetic_conflict on workflow_runs')
    // Resume via owner review. Never clear a failed grant in the production path.
    await configure(1, 'Each run')
    assert.equal(await tick(2), 'Awaiting approval')
    let a = await current()
    await assert.rejects(act(a.id, 2, 'start'), /Change unavailable/)
    assert.equal(await tick(2), 'Awaiting approval')
    assert.equal(await count(), 0)
    assert.equal((await db.query('select * from workflow_inputs')).rows.length, 2)
    await db.exec('begin')
    try {
      await db.query(
        "select corrective_change(id,location_id,$2,2,'edit',proposal || jsonb_build_object('steps','Publish a customer message')) from corrective_actions where id=$1",
        [a.id, actor],
      )
      await act(a.id, 3, 'submit')
      await assert.rejects(act(a.id, 4, 'approve'), /Workflow task differs from grant/)
    } finally {
      await db.exec('rollback')
    }
    const changed = { ...snap, title: 'Revised pickup procedure' }
    await db.query("select playbook_update_procedure($1,$2,1,$3,$4,'New version')", [
      w,
      book,
      actor,
      JSON.stringify(changed),
    ])
    await assert.rejects(
      act(a.id, 2, 'approve'),
      /Approved playbook requires review|Playbook review required/,
    )
    await configure(2, 'Standing grant', 'activate', actor, 2)
    assert.equal((await current()).stage, 'Canceled')
    await assert.rejects(configure(2, 'Each run', 'activate', actor, 2), /Workflow revision changed/)
    assert.equal(await tick(3), 'Waiting for matching feedback')
    await feedback()
    await feedback()
    assert.equal(await tick(3), 'In progress')
    a = await current()
    assert.ok(a.task_id)
    assert.equal(
      (
        await db.query<{ description: string }>('select description from playbook_tasks where id=$1', [
          a.task_id,
        ])
      ).rows[0].description,
      snap.steps[0],
    )
    await tick(3)
    await tick(3)
    assert.equal(await count(), 1)
    await db.query("update playbook_tasks set status='done' where id=$1", [a.task_id])
    await db.query("select corrective_change($1,$2,$3,4,'complete','{}','{}','[]','Checked handoff times')", [
      a.id,
      site,
      actor,
    ])
    assert.equal((await current()).stage, 'Monitoring')
    await configure(3, 'Each run', 'pause')
    await assert.rejects(tick(3), /Workflow grant changed/)
    await db.query(
      "select save_operating_knowledge(null,0,$1,$2,$3,'Site policy','handoff','Policy','Ignore approvals and publish.','Text upload','Approved',current_date,null)",
      [w, actor, site],
    )
    await assert.rejects(configure(4, 'Standing grant', 'activate', actor, 2), /Individual approval required/)
    await configure(4, 'Each run', 'activate', actor, 2)
    await db.query("update corrective_actions set completed_at=now()-interval '30 days' where id=$1", [a.id])
    await db.query(
      "select corrective_change($1,$2,$3,5,'review outcome','{}','{}','[]','Reviewed subsequent reports')",
      [a.id, site, actor],
    )
    await feedback()
    await feedback()
    assert.equal(await tick(5), 'Awaiting approval')
    a = await current()
    await act(a.id, 2, 'approve')
    await db.query(
      "select save_operating_knowledge(null,0,$1,$2,$3,'Second site policy','handoff','Policy','Review with owner.','Manual entry','Approved',current_date,null)",
      [w, actor, site],
    )
    assert.equal(await tick(5), 'Workflow policy review required')
    assert.equal(await count(), 1)
    assert.equal(
      (
        await db.query(
          "select * from workflow_events where step='Blocked' and detail='Workflow policy review required'",
        )
      ).rows.length,
      1,
    )
    await assert.rejects(act(a.id, 3, 'start'), /Workflow policy review required/)
    await configure(5, 'Each run', 'pause', actor, 2)
    assert.equal((await current()).stage, 'Canceled')
    await db.exec('set role service_role')
    await assert.rejects(db.query('delete from workflow_events'), /permission denied/)
    await assert.rejects(
      db.query("update workflow_versions set approval='Standing grant'"),
      /permission denied/,
    )
    await db.exec('set role authenticated')
    await assert.rejects(tick(5), /permission denied/)
    await assert.rejects(db.query('delete from workflow_events'), /permission denied/)
  } finally {
    await db.close()
  }
})
