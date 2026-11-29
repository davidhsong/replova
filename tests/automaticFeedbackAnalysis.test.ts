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
