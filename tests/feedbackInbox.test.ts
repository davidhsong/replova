import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { createDatabase } from './helpers/pilotDatabase'

test('inbox filters retain opposing mentions and count recurrence separately for each location', async () => {
  const db = await createDatabase(64)
  try {
    const fixture = await readFile('tests/sql/feedbackFlowDemo.sql', 'utf8')
    await db.exec(fixture)
    await db.exec(fixture.replaceAll('7170de00', '8270de00').replaceAll('flow-review@', 'second-flow@'))
    const sites = (
      await db.query<{ location_id: string; id: string }>(
        'select distinct on (location_id) location_id,id from tap_placards order by location_id,id',
      )
    ).rows
    const ids = sites.map((s) => s.location_id)
    const mention = (polarity: string) =>
      JSON.stringify([{ name: 'Fixture scheduling', polarity, excerpt: 'schedule' }])
    const add = (i: number) =>
      db.query(
        `insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status,sentiment,themes,praise_themes)
      values(gen_random_uuid(),$1,$2,3,'The schedule changed but the new schedule helped.',false,'ready','mixed',$3,$4)`,
        [ids[i], sites[i].id, mention('concern'), mention('praise')],
      )
    await add(0)
    await add(0)
    await add(1)
    const rows = await db.query<{
      result: { total: number; rows: { location_id: string; themes: unknown[] }[] }
    }>(
      `select feedback_inbox_page($1::uuid[],null,current_date,p_polarity=>'praise',p_sentiment=>'mixed',
        p_issue=>'other:fixture scheduling',p_topic=>'Fixture scheduling',p_include_mixed_mentions=>true,p_limit=>1,p_offset=>1) result`,
      [ids],
    )
    assert.equal(rows.rows[0].result.total, 2)
    assert.equal(rows.rows[0].result.rows.length, 1)
    assert.equal(rows.rows[0].result.rows[0].location_id, ids[0])
    assert.equal(rows.rows[0].result.rows[0].themes.length, 2)
    for (const role of ['anon', 'authenticated']) {
      await db.exec('set role ' + role)
      await assert.rejects(
        db.query('select feedback_inbox_page($1::uuid[], null, current_date)', [ids]),
        /permission denied/,
      )
      await assert.rejects(
        db.query('select * from feedback_inbox_topics($1::uuid[], null, current_date)', [ids]),
        /permission denied/,
      )
      await db.exec('reset role')
    }
  } finally {
    await db.close()
  }
})
