import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { createDatabase, applyMigration } from './helpers/pilotDatabase'
import { rankPlacements, type Contribution } from '../lib/pilot/placements'

test('placement history, reconciliation, period membership and permissions', async () => {
  const db = await createDatabase(42)
  const location = '7170de00-69ce-4280-854c-ba19c7325401'
  const other = location.replace('7170', '8270')
  const legacy = location.replace('5401', '5501')
  const fixture = await readFile('tests/sql/feedbackFlowDemo.sql', 'utf8')
  try {
    await db.exec(fixture)
    await db.exec(
      fixture.replaceAll('7170de00', '8270de00').replaceAll('flow-review@', 'second-flow@'),
    )
    const opened = (
      await db.query<{ encounter: string }>('select * from tap_open($1,false)', [legacy])
    ).rows[0]
    await applyMigration(db, '043_feedback_placements.sql')
    const report = async (
      start: string | null = null,
      end: string | null = null,
      branch = location,
    ) =>
      (
        await db.query<{ data: Contribution[] }>('select tap_placement_report($1,$2,$3) data', [
          branch,
          start,
          end,
        ])
      ).rows[0].data
    assert.equal(rankPlacements(await report(), 'device').unknown, 9)
    await db.query("select tap_submit($1,$2,5,'')", [legacy, opened.encounter])
    assert.equal(rankPlacements(await report(), 'placement').unknown, 10)
    const assign = async (
      name: string,
      product: string,
      spot: string,
      unit: string | null = null,
      branch = location,
    ) =>
      (
        await db.query<{ id: string }>(
          "select tap_assign_device($1,$2,$3,$4,$5,'America/Los_Angeles') id",
          [branch, unit, name, product, spot],
        )
      ).rows[0].id
    const submit = async (unit: string, preview = false) => {
      const { encounter } = (
        await db.query<{ encounter: string }>('select * from tap_open($1,$2)', [unit, preview])
      ).rows[0]
      await db.query("select tap_submit($1,$2,4,'')", [unit, encounter])
      return encounter
    }
    const devices: string[] = []
    for (const [name, product, spot, n] of [
      ['Dot A', 'Dot', 'Front desk', 18],
      ['Tap B', 'Tap', 'Front desk', 10],
      ['Tap C', 'Tap', 'Entrance', 24],
      ['Dot D', 'Dot', 'Lounge', 7],
      ['Dot E', 'Dot', 'Lounge', 0],
    ] as const) {
      const id = await assign(name, product, spot)
      devices.push(id)
      for (let i = 0; i < n; i++) await submit(id)
    }
    const [a, , c] = devices
    const data = (await report()).filter((r) => r.device)
    for (const view of ['placement', 'device', 'product'] as const)
      assert.equal(rankPlacements(data, view).total, 59)
    assert.equal(
      rankPlacements(data, 'placement').message,
      'Front desk collected 28 responses, 4 more than Entrance.',
    )
    assert.equal(
      rankPlacements(data, 'device').message,
      'Tap C collected 24 responses, 6 more than Dot A.',
    )
    assert.deepEqual(
      rankPlacements(data, 'product').rows.map((r) => [r.label, r.n, r.devices.size]),
      [
        ['Tap', 34, 2],
        ['Dot', 25, 3],
      ],
    )
    assert.equal(rankPlacements(data, 'device').rows.at(-1)?.n, 0)
    assert.equal(rankPlacements(data, 'device', 'Dot').total, 25)
    await submit(a, true)
    const open = (await db.query<{ encounter: string }>('select * from tap_open($1,false)', [a]))
      .rows[0].encounter
    await assign('', '', 'Entrance', a)
    await db.query("select tap_submit($1,$2,3,'A comment')", [a, open])
    await submit(a)
    await db.query(
      "update tap_placements set name='Welcome' where location_id=$1 and name='Front desk'",
      [location],
    )
    const visits = (
      await db.query<{ placement: string }>(
        'select * from tap_visits($1,null,null,$2,null,false)',
        [location, a],
      )
    ).rows
    assert.equal(visits.filter((r) => r.placement === 'Welcome').length, 19)
    assert.equal(visits.filter((r) => r.placement === 'Entrance').length, 1)
    assert.deepEqual(
      (await report())
        .filter((r) => r.device === a)
        .map((r) => r.n)
        .sort((x, y) => x - y),
      [1, 19],
    )
    await db.query('update tap_feedback set placement_id=null where id=$1', [open])
    assert.equal(rankPlacements(await report(), 'device').rows.find((r) => r.id === a)?.n, 20)
    assert.equal(rankPlacements(await report(), 'placement').unknown, 11)
    assert.match(
      rankPlacements(await report(), 'placement').message,
      /Among submissions with known placement/,
    )
    const foreign = await assign('Dot A', 'Dot', 'Welcome', null, other)
    await assert.rejects(assign('', '', 'Unauthorized', foreign))
    assert.ok(!(await report()).some((r) => r.device === foreign))
    assert.ok(
      !(await db.query('select * from tap_visits($1,null,null,$2,null,false)', [location, foreign]))
        .rows.length,
    )
    const edge = await submit(c)
    await db.query(
      "update tap_feedback set created_at='2026-11-01 06:59:59Z',analysis_status='failed' where id=$1",
      [edge],
    )
    assert.equal(rankPlacements(await report('2026-10-31', '2026-10-31'), 'device').total, 1)
    await db.query("update tap_feedback set created_at='2026-11-01 07:00Z' where id=$1", [edge])
    assert.equal(rankPlacements(await report('2026-10-31', '2026-10-31'), 'device').total, 0)
    assert.equal(rankPlacements(await report('2026-11-01', '2026-11-01'), 'device').total, 1)
    await db.query('update tap_placards set revoked_at=now() where id=$1', [devices[4]])
    assert.equal((await db.query('select * from tap_open($1,false)', [devices[4]])).rows.length, 0)
    assert.ok((await report()).some((r) => r.device === devices[4] && r.n === 0 && r.deployed))
    await db.exec('set role authenticated')
    await assert.rejects(report())
    await assert.rejects(assign('Forbidden', 'Dot', 'Lounge'))
  } finally {
    await db.close()
  }
})

test('leader wording includes all ties, one source and empty periods', () => {
  const rows = ['North', 'East', 'West'].map((placement) => ({
    spot: placement,
    placement,
    device: null,
    name: null,
    product: null,
    deployed: false,
    n: 4,
  }))
  assert.match(
    rankPlacements(rows, 'placement').message,
    /East, North, and West tied with 4 responses each/,
  )
  assert.equal(
    rankPlacements(rows.slice(0, 1), 'placement').message,
    'North collected 4 responses.',
  )
  assert.match(
    rankPlacements(
      rows.map((r) => ({ ...r, n: 0 })),
      'placement',
    ).message,
    /No customer submissions/,
  )
})
