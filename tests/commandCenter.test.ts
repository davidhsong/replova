import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { createDatabase } from './helpers/pilotDatabase'
import { commandFilters, type Operations } from '../lib/commandCenter'
import { ratingTotals } from '../lib/workspaceRatings'
import type { Summary } from '../lib/workspaceFeedback'

test('ratings weight submissions and distinguish a missing sample from zero positive ratings', () => {
  assert.deepEqual(ratingTotals([]), { count: 0, points: 0, high: 0, low: 0, average: null, highShare: null })
  const row = { day: '2026-03-12', n: 1, points: 1, high: 0, mid: 0, low: 1 }
  assert.equal(ratingTotals([row]).highShare, 0)
  assert.equal(ratingTotals([row, { ...row, n: 9, points: 45, high: 9, low: 0 }]).average, 4.6)
})
test('workspace preferences restore authorized locations and valid dates while preserving deep links', () => {
  const saved = 'range=custom&location=west&start=2026-10-01&end=2026-10-10'
  assert.deepEqual(commandFilters({}, saved, ['west']), {
    location: 'west',
    range: 'custom',
    start: '2026-10-01',
    end: '2026-10-10',
  })
  assert.deepEqual(commandFilters({ range: '7' }, saved, []), { range: '7' })
  assert.deepEqual(commandFilters({ location: 'all', range: '30' }, saved, ['west']), {
    location: 'all',
    range: '30',
  })
  assert.deepEqual(commandFilters({}, 'range=custom&start=invalid&end=2026-10-10', []), {})
})
test('operational aggregates preserve date, approval, tenant, location, plan and event boundaries', async () => {
  const db = await createDatabase(69)
  try {
    const seed = await readFile('tests/sql/feedbackFlowDemo.sql', 'utf8')
    await db.exec(seed)
    await db.exec(seed.replaceAll('7170de00', '8270de00').replaceAll('flow-review@', 'other-flow@'))
    const site = '7170de00-69ce-4280-854c-ba19c7325401',
      actor = site.replace('5401', '5001'),
      foreign = site.replace('7170de00', '8270de00')
    const workspace = (
      await db.query<{ workspace_id: string }>('select workspace_id from restaurants where id=$1', [site])
    ).rows[0].workspace_id
    const inspect = async (start: string | null, end: string, loc: string | null = site, who = actor) =>
      (
        await db.query<{ v: Operations }>('select command_center_operations($1,$2,$3,$4,$5) v', [
          workspace,
          who,
          loc,
          start,
          end,
        ])
      ).rows[0].v
    const addSite = (
      await db.query<{ id: string }>(
        "insert into restaurants(name,owner_email,workspace_id,pilot_timezone,active) select 'East',owner_email,workspace_id,'America/New_York',true from restaurants where id=$1 returning id",
        [site],
      )
    ).rows[0].id
    const id = randomUUID()
    await db.query(
      "insert into corrective_actions(id,location_id,origin,sources,proposal) values($1,$2,'{\"kind\":\"Investigation\"}','[]','{}')",
      [id, site],
    )
    for (const [rev, stage, op, at] of [
      [1, 'Draft', 'create', '2026-11-11 06:59Z'],
      [2, 'Awaiting approval', 'submit', '2026-11-13 07:59Z'],
      [3, 'Approved', 'approve', '2026-11-13 08:00Z'],
    ])
      await db.query(
        'insert into corrective_action_events(action_id,revision,stage,operation,at,actor,note,proposal) values($1,$2,$3,$4,$5,$6,\'\',\'{"title":"Check handoff"}\')',
        [id, rev, stage, op, at, actor],
      )
    const middle = await inspect('2026-11-12', '2026-11-12')
    assert.equal(middle.approvals, 1)
    assert.equal(middle.queue[0].revision, 2)
    assert.deepEqual(
      middle.activity.map((a) => [a.label, a.n]),
      [['Approval requests', 1]],
    )
    assert.equal((await inspect('2026-11-13', '2026-11-13')).queueCount, 0)
    assert.equal((await inspect(null, '2026-11-12')).activity.length, 2)
    assert.equal((await inspect(null, '2026-11-12', foreign)).queueCount, 0)
    assert.equal(
      (await inspect(null, '2026-11-12', site, actor.replace('7170de00', '8270de00'))).activity.length,
      0,
    )
    assert.equal((await inspect(null, '2026-11-12', addSite)).queueCount, 0)
    assert.equal((await inspect(null, '2026-11-12', null)).queueCount, 1)
    const cid = randomUUID()
    await db.query(
      "insert into assistant_conversations(id,workspace_id,user_id,title,location_ids,start_day,end_day,focus) values($1,$2,$3,'Synthetic investigation',$4,'2026-11-10','2026-11-12','auto')",
      [cid, workspace, actor, [site, addSite]],
    )
    await db.query(
      "insert into assistant_turns(id,conversation_id,status,question,lease,updated_at) values(gen_random_uuid(),$1,'failed','Synthetic query',gen_random_uuid(),'2026-11-12 21:00Z')",
      [cid],
    )
    const failed = async (loc: string | null) =>
      (await inspect(null, '2026-11-12', loc)).activity.some((a) => a.label === 'Investigations failed')
    assert.equal(await failed(site), false)
    assert.equal(await failed(null), true)
    await db.query("update accounts set plan='starter' where auth_user_id=$1", [actor])
    assert.equal(await failed(null), false)
    const run = randomUUID()
    await db.query("insert into issue_playbooks(id,location_id,quarter_start,theme,snapshot) values($1,$2,'2026-10-01','Synthetic provider run','{}')",[run,site])
    for (const [revision,detail] of [
      [1,{status:'Prepared provider action'}],
      [2,{status:'Provider result recorded',receipt:{reference:'synthetic-receipt'}}],
      [3,{status:'Provider work stopped. Check the integration and authorized limits, then resume.'}],
      [4,{status:'Simulation · Simulated service completed'}],
    ]) await db.query("insert into issue_activity(run_id,revision,detail,created_at) values($1,$2,$3,'2026-11-12 18:00Z')",[run,revision,JSON.stringify(detail)])
    const provider=(await inspect('2026-11-12','2026-11-12')).activity.filter(a=>a.kind==='workflow')
    assert.deepEqual(provider.map(a=>[a.label,a.n,a.revision]),[['Provider exceptions',1,3],['Provider steps executed',1,2]])
    await db.query("update issue_playbooks set archived_at=now() where id=$1",[run])
    assert.ok(!(await inspect(null,'2026-11-12')).activity.some(a=>a.kind==='workflow'))
    await db.query(
      `insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status,created_at,themes)
      select gen_random_uuid(),$1,$2,case when i<=500 then 5 else 2 end,'Long wait for pickup',i>2000,'ready','2026-12-02 18:00Z',
      '[{"name":"Wait times","polarity":"concern","excerpt":"Long wait for pickup"}]' from generate_series(1,2010) i`,
      [site, site.replace('5401', '5501')],
    )
    const data = (
      await db.query<{ s: Summary }>("select dashboard_summary($1,'2026-12-02','2026-12-02') s", [[site]])
    ).rows[0].s
    assert.deepEqual(ratingTotals(data.days), {
      count: 2000,
      high: 500,
      low: 1500,
      points: 5500,
      average: 2.75,
      highShare: 25,
    })
    const large = await inspect('2026-12-02', '2026-12-02')
    assert.equal(large.patterns[0].reports, 2000)
    assert.equal(large.patterns[0].title, 'Pickup delays')
    assert.equal((await inspect('2026-12-03', '2026-12-03')).patterns.length, 0)
    await db.exec('set role authenticated')
    await assert.rejects(inspect(null, '2026-11-12'), /permission denied/)
  } finally {
    await db.close()
  }
})
