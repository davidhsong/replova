import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { createDatabase } from './helpers/pilotDatabase'

test('model reservations recover unsent work, bound attempts and keep ambiguous spend reserved', async t => {
  const db = await createDatabase(42)
  t.after(() => db.close())
  const value = async (query: string, args: unknown[] = []) =>
    Object.values((await db.query<Record<string, string>>('select ' + query, args)).rows[0])[0]
  const prepare = (job: string, lease: string) => value("model_prepare($1,'feature',$2)",[job,lease])
  const claim = (job: string, lease: string, cost = 1) =>
    value("model_claim($1,$2,'test','rate-bucket',$3,8,600)", [job,lease,cost])
  const finish = (job: string, lease: string, result: string) =>
    value("model_finish($1,$2,$3,null,null,'test',null,null,null,50)", [job,lease,result])
  const expire = () => db.exec("update model_jobs set lease_until=now()-interval '2 days'")
  const a = randomUUID(), b = randomUUID()
  assert.deepEqual(await Promise.all([prepare('job',a),prepare('job',b)]), ['prepared_here','prepared'])
  await expire()
  assert.equal(await prepare('job',b),'prepared_here')
  assert.equal(await claim('job',a),'busy')
  assert.equal(await claim('job',b),'dispatch')
  assert.equal(await prepare('job',a),'unknown')
  await finish('job',b,'uncertain')
  await expire()
  assert.equal(await prepare('job',a),'uncertain')
  assert.equal(await value("count(*)::text from api_usage_log where job_key='job' and input_tokens is null and request_id is null"),'1')
  assert.equal(await prepare('second',a),'prepared_here')
  assert.equal(await claim('second',a,20),'budget')
  assert.equal(await claim('second',a),'dispatch')
  await finish('second',a,'rate_limited')
  assert.equal(await prepare('second',b),'rate_limited')
  await expire()
  assert.equal(await prepare('second',b),'prepared_here')
  assert.equal(await claim('second',b),'dispatch')
  await finish('second',b,'rate_limited')
  await expire()
  assert.equal(await prepare('second',a),'rate_limited')
  assert.equal(await value("count(*)::text from api_usage_log where job_key='second'"),'2')
  await db.exec('set role authenticated')
  await assert.rejects(prepare('third',a), /permission denied/)
})
