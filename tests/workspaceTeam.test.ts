import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabase } from './helpers/pilotDatabase'
import { devicePublicPath } from '../lib/deviceSetupModel'

test('named device URLs retain the stable ID', () => {
  assert.equal(devicePublicPath('stable-id','Café Counter'),'/cafe-counter/t/stable-id')
  assert.equal(devicePublicPath('stable-id','?!'),'/t/stable-id')
})

test('workspace employee counts and feedback filters agree and exclude test visits', async()=>{
  const db=await createDatabase(50)
  try {
    await db.exec(await readFile('tests/sql/feedbackFlowDemo.sql','utf8'))
    const {rows:[location]}=await db.query<{ id:string; workspace_id:string }>('select id,workspace_id from restaurants where workspace_id is not null limit 1')
    const {rows:[placard]}=await db.query<{ id:string }>('select id from tap_placards where location_id=$1 limit 1',[location.id])
    const add=async(name:string)=>(await db.query<{id:string}>(
      "insert into playbook_people(workspace_id,display_name,job_title) values($1,$2,'Service lead') returning id",
      [location.workspace_id,name])).rows[0].id
    const adrian=await add('Adrian Chen'), other=await add('Adrian Bennett'), noMention=await add('Melody Shore')
    await db.query(`insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status)
      values(gen_random_uuid(),$1,$2,5,'Adrian Chen was helpful. Adrian Chen explained the process.',false,'ready'),
            (gen_random_uuid(),$1,$2,5,'Adrian helped',false,'ready'),
            (gen_random_uuid(),$1,$2,5,'Test for Adrian Chen',true,'ready')`,[location.id,placard.id])
    const {rows:stats}=await db.query<{id:string; private_count:number}>('select id,private_count::int from dashboard_team_stats($1,array[$2]::uuid[])',[location.workspace_id,location.id])
    assert.equal(stats.find(row=>row.id===adrian)?.private_count,1)
    assert.equal(stats.find(row=>row.id===other)?.private_count,0)
    assert.equal(stats.find(row=>row.id===noMention)?.private_count,0)
    const {rows:[{result}]}=await db.query<{result:{total:number;rows:{comment:string}[]}}>(
      'select dashboard_employee_feedback(array[$1]::uuid[],null,current_date,p_employee=>$2) result',[location.id,adrian])
    assert.equal(result.total,1)
    assert.match(result.rows[0].comment,/explained the process/)
    assert.equal((await db.query('select 1 from dashboard_employee_reviews($1,array[$2]::uuid[],$3)',[location.workspace_id,location.id,adrian])).rows.length,0)
    await db.exec('set role anon')
    await assert.rejects(db.query('select * from dashboard_team_stats($1,array[$2]::uuid[])',[location.workspace_id,location.id]),/permission denied/)
  } finally {await db.close()}
})
