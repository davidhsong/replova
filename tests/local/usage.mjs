import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { chromium } from 'playwright-core'

export async function verifyUsage({ origin, session, client, modelCalls, cron }) {
  assert.equal(origin, 'http://127.0.0.1:3673')
  const scalar = async (sql, params = []) => Object.values((await client.query(sql, params)).rows[0])[0]
  const location = await scalar("select tap_first_location(id,'Test location','America/Los_Angeles',true) from business_workspaces limit 1")
  const review = await scalar("insert into reviews(restaurant_id,rating,review_text) values($1,5,'Great visit') returning id", [location])
  const run = await scalar("insert into issue_playbooks(location_id,quarter_start,theme,snapshot,state) values($1,current_date,'Fixture',$2,$3) returning id",
    [location, { timezone: 'America/Los_Angeles', start: '2026-01-01', captured: '2026-01-02', total: 0, evidence: [] }, { authorized: true }])
  await client.query("insert into issue_activity(run_id,revision,detail) select $1,n,jsonb_build_object('status','Fixture') from generate_series(1,30) n",[run])
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.context().addCookies([{ name: 'sb-127-auth-token', value: 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'), url: origin }])
    await page.goto(origin + '/dashboard/playbooks/' + run)
    await page.getByText('View details and provider activity', { exact: true }).click()
    await page.getByRole('link', { name: 'Older activity' }).click()
    await page.getByRole('link', { name: 'Latest activity' }).waitFor()
    await page.waitForTimeout(12500)
    await page.reload()
    assert.equal(await scalar('select count(*)::int from issue_activity where run_id=$1', [run]), 30)
    assert.deepEqual(modelCalls, [])
    const post = async (path, body) => {
      // Next normalizes the loopback request URL to localhost in development.
      const base = path === '/api/demo/chat' ? origin.replace('127.0.0.1', 'localhost') : origin
      const response = await page.request.post(base + path, { headers: { Origin: base }, data: body })
      assert.equal(response.status(), 200, await response.text())
      return response.json()
    }
    const queue = () => post('/api/replies/generate', { reviewId: review })
    const [a,b] = await Promise.all([queue(),queue()])
    assert.equal(a.queueId, b.queueId)
    assert.equal((await queue()).queueId, a.queueId)
    assert.deepEqual(modelCalls, ['auto_reply'])
    const chat = { product: 'Dot', question: 'Which themes repeat?', history: [], turnId: randomUUID() }
    await Promise.all([post('/api/demo/chat', chat), post('/api/demo/chat', chat)])
    await post('/api/demo/chat', chat)
    assert.equal(modelCalls.length, 2)
    await post('/api/demo/chat', { ...chat, turnId: randomUUID() })
    assert.equal(modelCalls.length, 3)
    // Lose a queue delivery after the paid response, then replay through the normal route.
    const other = await scalar("insert into reviews(restaurant_id,rating,review_text) values($1,4,'Good visit') returning id", [location])
    await client.query(`create function fixture_queue_failure() returns trigger language plpgsql as $$
      begin raise exception 'fixture save failure'; end $$;
      create trigger fixture_queue_failure before insert on reply_queue for each row execute function fixture_queue_failure()`)
    const failed = await page.request.post(origin+'/api/replies/generate', { data: { reviewId: other } })
    assert.equal(failed.status(), 500)
    await client.query('drop trigger fixture_queue_failure on reply_queue')
    await post('/api/replies/generate', { reviewId: other })
    assert.equal(modelCalls.length, 4)
    const placard = await scalar("insert into tap_placards(location_id) values($1) returning id", [location])
    const encounter = await scalar('select encounter from tap_open($1,false)',[placard])
    await scalar("select tap_submit($1,$2,4,'')",[placard,encounter])
    const response = await fetch(origin+'/api/cron/pilot', { headers: { Authorization: 'Bearer '+cron } })
    assert.equal(response.status,200)
    assert.equal(modelCalls.length, 4)
    assert.equal(await scalar("select count(*)::int from api_usage_log where service='openai' and result='complete' and request_id is not null and input_tokens=12 and output_tokens=9"), 4)
    console.log('History and rating-only feedback: zero model calls. Concurrent replies: one call and one queue item. Duplicate chat: one call. Deliberate new turn: one additional call.')
  } finally { await browser.close() }
}
