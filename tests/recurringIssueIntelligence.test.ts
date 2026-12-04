import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { createDatabase } from './helpers/pilotDatabase'

test('issue detection, correction, tenant boundaries, verified resolution and recurrence', async () => {
  const db = await createDatabase(65)
  try {
    const fixture = await readFile('tests/sql/feedbackFlowDemo.sql', 'utf8')
    await db.exec(fixture)
    await db.exec(fixture.replaceAll('7170de00', '8270de00').replaceAll('flow-review@', 'second-flow@'))
    const loc = '7170de00-69ce-4280-854c-ba19c7325401',
      other = loc.replace('7170de00', '8270de00')
    const actor = loc.replace('5401', '5001')
    async function add(location: string, comment: string, praise = false) {
      return (
        await db.query<{ id: string }>(
          `insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status,themes,praise_themes)
        values(gen_random_uuid(),$1,$2,3,$3,false,'ready',$4,$5) returning id`,
          [
            location,
            location.replace('5401', '5501'),
            comment,
            JSON.stringify(
              comment && !praise
                ? Array(2).fill({ name: 'Wait times', excerpt: comment, polarity: 'concern' })
                : [],
            ),
            JSON.stringify(praise ? [{ name: 'Wait times', excerpt: comment, polarity: 'praise' }] : []),
          ],
        )
      ).rows[0].id
    }
    await add(loc, 'The pickup wait was excessive.')
    const second = await add(loc, 'Collection took ages.')
    await db.query(`update tap_feedback set sentiment='mixed',comment=comment||' Checkout was quick.',
      praise_themes='[{"name":"Wait times","excerpt":"Checkout was quick.","polarity":"praise"}]' where id=$1`,[second])
    await add(loc, 'Delivery was late.')
    await add(loc, 'Quick pickup!', true)
    await add(other, 'Our pickup was delayed.')
    for (let i = 0; i < 19; i++) await add(loc, '')
    const signals = async () =>
      (
        await db.query<{ title: string; pattern: string; n: number }>(
          `select title,pattern,sum(n)::int n from recurring_issue_days(array[$1::uuid],current_date-1,current_date+1) where pattern<>'' group by 1,2 order by n desc`,
          [loc],
        )
      ).rows
    const [pickup, delivery] = await signals()
    assert.equal(pickup.title, 'Pickup delays')
    assert.equal(pickup.n, 2)
    assert.equal(delivery.n, 1)
    const inbox = await db.query<{ data: { total: number } }>(
      'select feedback_inbox_page(array[$1,$2]::uuid[],current_date-1,current_date+1,p_issue=>$3) data',
      [loc, other, 'pattern/' + pickup.pattern],
    )
    assert.equal(inbox.rows[0].data.total, 2)
    const stage = async (value: string, prev: number, user = actor) =>
      (
        await db.query<{ ok: boolean }>(
          `select record_recurring_transition($1,$2,current_date-1,current_date+1,$3,$4,null,'Checked follow-up evidence',$5) ok`,
          [loc, pickup.pattern, user, value, prev],
        )
      ).rows[0].ok
    const last = async () =>
      (
        await db.query<{ id: number }>(
          'select id::int id from recurring_issue_events order by id desc limit 1',
        )
      ).rows[0].id
    await assert.rejects(stage('Monitoring', 0, actor.replace('7170de00', '8270de00')))
    assert.equal(await stage('Monitoring', 0), true)
    assert.equal(await stage('Monitoring', 0), false)
    assert.equal(await stage('Resolved', await last()), false)
    // Move the entire baseline back together. Subsequent visits belong to a separate cohort.
    await db.exec(
      "update tap_feedback set created_at=created_at-interval '8 days'; update recurring_issue_events set at=now()-interval '7 days 1 hour'",
    )
    for (let i = 0; i < 20; i++) await add(loc, '')
    assert.equal(await stage('Resolved', await last()), true)
    await add(loc, 'The collection queue was slow.')
    assert.equal(await stage('Reopened', await last()), false)
    await add(loc, 'The pickup was delayed again.')
    assert.equal(await stage('Reopened', await last()), true)
    await db.query("update tap_feedback set themes='[]' where id=$1", [second])
    assert.equal(
      (
        await db.query(
          'select id from recurring_observations(array[$1::uuid],null,current_date+1) where id=$2',
          [loc, second],
        )
      ).rows.length,
      0,
    )
    await db.exec('set role authenticated')
    await assert.rejects(
      db.query('select * from recurring_issue_days(array[$1::uuid],current_date,current_date)', [other]),
      /permission denied/,
    )
    await assert.rejects(db.query('select * from recurring_issue_events'), /permission denied/)
  } finally {
    await db.close()
  }
})
