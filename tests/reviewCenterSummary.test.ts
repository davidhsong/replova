import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { createDatabase } from './helpers/pilotDatabase'

test('review summary covers the full authorized history and distinguishes an empty location from a denied one', async () => {
  const db = await createDatabase(71)
  try {
    await db.exec(await readFile('tests/sql/feedbackFlowDemo.sql', 'utf8'))
    const site = '7170de00-69ce-4280-854c-ba19c7325401'
    const actor = site.replace('5401', '5001')
    const read = async (owner: string) =>
      (await db.query('select * from review_center_summary($1,$2)', [owner, site])).rows
    assert.deepEqual(await read(randomUUID()), [])
    assert.deepEqual(await read(actor), [
      { total: 0, unreplied: 0, urgent: 0, positive: 0, rated: 0, average: null, this_month: 0 },
    ])
    await db.query(
      `insert into reviews(restaurant_id,author,rating,status,review_timestamp)
      select $1,'Synthetic guest ' || i,case when i<1001 then 5 else 1 end,case when i<1001 then 'replied' else 'pending' end,
        extract(epoch from now() - case when i=1 then interval '100 days' else interval '0' end)::bigint
      from generate_series(1,1205) i`,
      [site],
    )
    const [summary] = (await read(actor)) as {
      total: number
      unreplied: number
      urgent: number
      positive: number
      rated: number
      average: string
      this_month: number
    }[]
    assert.deepEqual(
      [summary.total, summary.unreplied, summary.urgent, summary.positive, summary.rated, summary.this_month],
      [1205, 205, 205, 1000, 1204, 1204],
    )
    assert.ok(Math.abs(Number(summary.average) - (999 * 5 + 205) / 1204) < 1e-8)
    assert.deepEqual(await read(randomUUID()), [])
    const insights = () =>
      db.query<{ keywords: string[]; mentions: string[] }>(
        'select * from review_center_intelligence($1,$2)',
        [actor, site],
      )
    await db.query(
      "update reviews set keywords=array['handoff'],staff_mentions=array['Synthetic owner'],sentiment_label='positive',sentiment_score=0.7 where restaurant_id=$1 and rating=5",
      [site],
    )
    const [row] = (await insights()).rows
    assert.deepEqual(row.keywords, ['handoff'])
    assert.deepEqual(row.mentions, ['Synthetic owner'])
    await db.query("update accounts set plan='starter' where auth_user_id=$1", [actor])
    assert.deepEqual((await insights()).rows, [])
    await db.exec('set role authenticated')
    await assert.rejects(read(actor), /permission denied/)
  } finally {
    await db.close()
  }
})
