import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { applyMigration, createDatabase } from './helpers/pilotDatabase'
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

test('department and job title changes backfill, preserve assignments and stay workspace scoped', async()=>{
  const db=await createDatabase(50)
  try {
    await db.exec(await readFile('tests/sql/feedbackFlowDemo.sql','utf8'))
    const {rows:[{id:workspace,account_id:account}]}=await db.query<{id:string;account_id:string}>(
      'select id,account_id from business_workspaces limit 1')
    const {rows:[{id:otherWorkspace}]}=await db.query<{id:string}>(
      "insert into business_workspaces(account_id,name) values($1,'Other workspace') returning id",[account])
    await db.query("insert into playbook_people(workspace_id,display_name,job_title,department) values($1,'Legacy member','Service lead','Service'),($2,'Other member','Service lead','Service')",[workspace,otherWorkspace])
    await applyMigration(db,'051_team_directory_options.sql')
    const {rows:options}=await db.query<{id:string;kind:string;name:string}>('select id,kind,name from team_directory_options where workspace_id=$1',[workspace])
    assert.deepEqual(options.map(option=>option.name).sort(),['Service','Service lead'])
    const department=options.find(option=>option.kind==='department')!.id
    const title=options.find(option=>option.kind==='title')!.id
    const manage=(space:string,kind:string,id:string|null,name:string|null,replacement:string|null=null)=>
      db.query<{id:string}>('select manage_team_directory_option($1,$2,$3,$4,$5) id',[space,kind,id,name,replacement])
    const {rows:[{id:replacement}]}=await manage(workspace,'department',null,'Operations')
    await assert.rejects(manage(workspace,'department',null,'operations'),/duplicate key/)
    await assert.rejects(manage(otherWorkspace,'department',department,'Out of scope'),/no rows/)
    await assert.rejects(manage(workspace,'department',department,null),/Choose a replacement/)
    await manage(workspace,'department',department,null,replacement)
    await manage(workspace,'title',title,'Customer service lead')
    const {rows:[member]}=await db.query<{department:string;job_title:string}>(
      'select department,job_title from playbook_people where workspace_id=$1',[workspace])
    assert.deepEqual(member,{department:'Operations',job_title:'Customer service lead'})
    const {rows:[other]}=await db.query<{department:string;job_title:string}>(
      'select department,job_title from playbook_people where workspace_id=$1',[otherWorkspace])
    assert.deepEqual(other,{department:'Service',job_title:'Service lead'})
    assert.equal((await db.query("select id from team_directory_options where workspace_id=$1 and name='Service'",[workspace])).rows.length,0)
    const save=(newTitle:boolean)=>db.query("select save_team_member($1,null,null,'New member','Coordinator','Operations','Organize schedules.',$2,false)",[workspace,newTitle])
    await assert.rejects(save(false),/has changed/)
    await save(true)
    assert.equal((await db.query("select id from team_directory_options where workspace_id=$1 and name='Coordinator'",[workspace])).rows.length,1)
    await db.exec('set role authenticated')
    await assert.rejects(manage(workspace,'title',title,'Unauthorized'),/permission denied/)
    await assert.rejects(db.query('select * from team_directory_options'),/permission denied/)
  } finally {await db.close()}
})
