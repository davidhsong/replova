import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { applyMigration, createDatabase } from './helpers/pilotDatabase'
import { reportedThemes } from '../lib/pilot/flow'

test('active workspace locations analyze saved feedback by default and respect pause before dispatch', async () => {
  const db = await createDatabase(43)
  const fixture = await readFile('tests/sql/feedbackFlowDemo.sql', 'utf8')
  const id = '7170de00-69ce-4280-854c-ba19c7325401'
  try {
    await db.exec(fixture)
    await db.query("update tap_feedback set analysis_status='pending', created_at=now() where location_id=$1 and comment<>''", [id])
    await applyMigration(db, '044_automatic_feedback_analysis.sql')
    await db.exec("update tap_analysis_locations set remaining_claims=2")
    await db.exec('set role service_role')
    const claim = () => db.query<{ id: string; lease: string }>('select id,lease from tap_claim_scoped_analysis()')
    const job = (await claim()).rows[0]
    assert.ok(job)
    await db.query('update tap_analysis_locations set enabled=false where location_id=$1',[id])
    assert.equal((await claim()).rows.length,0)
    assert.equal((await db.query<{ ok: boolean }>('select tap_analysis_can_start($1,$2) as ok',[job.id,job.lease])).rows[0].ok,false)
    await db.query('update tap_analysis_locations set enabled=true where location_id=$1',[id])
    assert.equal((await db.query<{ n: number }>('select remaining_claims as n from tap_analysis_locations where location_id=$1',[id])).rows[0].n,1)
    assert.equal((await claim()).rows.length,1)
    assert.equal((await claim()).rows.length,0)
    await db.exec('reset role')
    await db.exec(fixture.replaceAll('7170de00','8270de00').replaceAll('flow-review@','second-flow@'))
    assert.equal((await db.query<{ n: number }>('select count(*)::int as n from tap_enabled_analysis_locations')).rows[0].n,2)
  } finally { await db.close() }
})

test('theme metric distinguishes paused, pending, unavailable and analyzed comments', () => {
  assert.equal(reportedThemes(0,{unavailable:2},false,false),'Analysis is off')
  assert.equal(reportedThemes(0,{pending:2},true,false),'Analysis pending')
  assert.equal(reportedThemes(0,{unavailable:2},true,true),'Analysis allowance reached')
  assert.equal(reportedThemes(0,{clear:2},true,false),0)
  assert.equal(reportedThemes(2,{unavailable:2},false,false),2)
})

test('enabled analysis covers historical comments, generic written feedback and ratings without adding false concerns', async () => {
  const db = await createDatabase(48)
  const fixture = await readFile('tests/sql/feedbackFlowDemo.sql', 'utf8')
  const location = '7170de00-69ce-4280-854c-ba19c7325401'
  try {
    await db.exec(fixture)
    const { rows:[{ id:placard }] } = await db.query<{ id: string }>('select id from tap_placards where location_id=$1 limit 1',[location])
    const add = async (comment: string, rating: number, status: string) => (await db.query<{ id: string }>(
      `insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status,created_at,next_attempt,attempts)
        values(gen_random_uuid(),$1,$2,$3,$4,false,$5,'2025-01-01','2025-01-02',7) returning id`,
      [location,placard,rating,comment,status])).rows[0].id
    const historical = await add('A historical note',4,'failed')
    const written = await add('Thank you',4,'ready')
    const rating = await add('',5,'ready')
    await applyMigration(db,'049_feedback_analysis_coverage.sql')
    const theme = async (id:string) => (await db.query<{ general_theme: string | null }>('select general_theme from tap_feedback where id=$1',[id])).rows[0].general_theme
    assert.equal(await theme(written),'General feedback')
    assert.equal(await theme(rating),'Positive rating')
    await db.exec('set role service_role')
    const job = (await db.query<{ id: string; lease: string }>('select id,lease from tap_claim_scoped_analysis()')).rows[0]
    assert.equal(job.id,historical)
    assert.equal((await db.query<{ ok: boolean }>('select tap_analysis_can_start($1,$2) as ok',[job.id,job.lease])).rows[0].ok,true)
    await db.query('update tap_analysis_locations set enabled=false where location_id=$1',[location])
    const paused = await add('',2,'ready')
    assert.equal(await theme(paused),null)
    await db.query('update tap_analysis_locations set enabled=true where location_id=$1',[location])
    assert.equal(await theme(paused),'Low rating')
    const result = await db.query<{ result: { rows: { general_theme: string; themes: unknown[] }[] } }>(
      'select dashboard_feedback(array[$1]::uuid[],null,current_date,p_entry=>$2) result',[location,paused])
    assert.equal(result.rows[0].result.rows[0].general_theme,'Low rating')
    assert.deepEqual(result.rows[0].result.rows[0].themes,[])
  } finally { await db.close() }
})
