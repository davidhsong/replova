import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { applyMigration, createDatabase } from './helpers/pilotDatabase'
import { devicePublicPath } from '../lib/deviceSetupModel'
import { isWorkspaceRosterRequest, membersByAuthority, orderTitleOptions, workspaceRosterMarkdown } from '../lib/teamHierarchy'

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

test('workspace owners are provisioned once and employee contacts stay workspace scoped', async()=>{
  const db=await createDatabase(51)
  try {
    await db.exec(await readFile('tests/sql/feedbackFlowDemo.sql','utf8'))
    const {rows:[workspace]}=await db.query<{id:string;account_id:string;owner_email:string}>(
      'select w.id,w.account_id,a.owner_email from business_workspaces w join accounts a on a.id=w.account_id limit 1')
    await applyMigration(db,'052_team_owner_and_contact.sql')
    const {rows:[other]}=await db.query<{id:string}>("insert into business_workspaces(account_id,name) values($1,'New Team') returning id",[workspace.account_id])
    await db.query("update business_workspaces set status='active' where id=$1",[other.id])
    const owners=await db.query<{workspace_id:string;contact_email:string}>('select workspace_id,contact_email from playbook_people where is_workspace_owner')
    assert.deepEqual(owners.rows.map(row=>row.workspace_id).sort(),[workspace.id,other.id].sort())
    assert.ok(owners.rows.every(row=>row.contact_email===workspace.owner_email))
    await assert.rejects(db.query('update playbook_people set active=false where workspace_id=$1 and is_workspace_owner',[workspace.id]),/playbook_active_workspace_owner/)
    assert.equal((await db.query<{matched:boolean}>("select dashboard_employee_match('The workspace was tidy','Workspace owner',true) matched")).rows[0].matched,false)
    const {rows:[member]}=await db.query<{id:string}>(`select save_team_member_contacts($1,null,null,'New Member','Coordinator','Service',
      '',true,true,'staff@example.test','+1 555 0100','Weekdays only') id`,[workspace.id])
    const saved=await db.query('select contact_email,contact_phone,contact_notes from playbook_people where id=$1',[member.id])
    assert.deepEqual(saved.rows,[{contact_email:'staff@example.test',contact_phone:'+1 555 0100',contact_notes:'Weekdays only'}])
    const {rows:[attempt]}=await db.query<{id:string|null}>(`select save_team_member_contacts($1,null,$2,'Wrong workspace','Business owner',
      'General Operations','',false,false,'other@example.test','','') id`,[other.id,member.id])
    assert.equal(attempt.id,null)
    assert.deepEqual((await db.query('select contact_email,contact_phone,contact_notes from playbook_people where id=$1',[member.id])).rows,saved.rows)
    await db.exec('set role authenticated')
    assert.equal((await db.query('select contact_email from playbook_people')).rows.length,0)
    await assert.rejects(db.query("select save_team_member_contacts($1,null,null,'Unauthorized','Business owner','General Operations','',false,false,'','','')",[workspace.id]),/permission denied/)
  } finally {await db.close()}
})

test('team and roster apply authority order and preserve complete surname lists',()=>{
  const catalog=['Barista','Manager','Supervisor'].map(name=>({name,authority_rank:null}))
  const titles=orderTitleOptions(catalog,false)
  assert.deepEqual(titles.map(title=>title.name),['Manager','Supervisor','Barista'])
  const data=[
    {id:'1',display_name:'Alondra',job_title:'Barista',is_workspace_owner:false},
    {id:'2',display_name:'David Song',job_title:'Barista',is_workspace_owner:true},
    {id:'3',display_name:'Carl',job_title:'Barista',is_workspace_owner:false},
    {id:'4',display_name:'Roy',job_title:'Manager',is_workspace_owner:false},
    {id:'5',display_name:'Marcel',job_title:'Supervisor',is_workspace_owner:false},
  ]
  const manual=orderTitleOptions([
    {name:'Barista',authority_rank:2},{name:'Manager',authority_rank:3},
    {name:'Supervisor',authority_rank:1},{name:'Regional director',authority_rank:null},
  ],true)
  assert.deepEqual(membersByAuthority(data,manual).map(person=>person.display_name),['David Song','Marcel','Alondra','Carl','Roy'])
  assert.equal(workspaceRosterMarkdown(data,titles),'**Manager**\n- Roy\n\n**Supervisor**\n- Marcel\n\n**Baristas**\n- Alondra\n- Carl\n- David Song')
  assert.equal(workspaceRosterMarkdown(data,manual).split('\n')[0],'**Supervisor**')
  assert.ok(isWorkspaceRosterRequest('Give me a list of all employees.'))
  assert.ok(isWorkspaceRosterRequest('Show me the team grouped by job title'))
  assert.ok(!isWorkspaceRosterRequest('List employees who had positive customer feedback.'))
})

test('saved title hierarchy rejects stale and cross-workspace orders and preserves manual overrides',async()=>{
  const db=await createDatabase(53)
  try {
    await db.exec(await readFile('tests/sql/feedbackFlowDemo.sql','utf8'))
    const {rows:[workspace]}=await db.query<{id:string;account_id:string}>('select id,account_id from business_workspaces limit 1')
    const {rows:[other]}=await db.query<{id:string}>("insert into business_workspaces(account_id,name) values($1,'Different team') returning id",[workspace.account_id])
    const {rows:local}=await db.query<{id:string; name:string}>(`insert into team_directory_options(workspace_id,kind,name)
      values($1,'title','Coordinator'),($1,'title','Manager') returning id,name`,[workspace.id])
    const {rows:[foreign]}=await db.query<{id:string}>("select id from team_directory_options where workspace_id=$1 and kind='title'",[other.id])
    const {rows:catalog}=await db.query<{id:string;name:string}>("select id,name from team_directory_options where workspace_id=$1 and kind='title' order by id",[workspace.id])
    const save=async(version:number, order:string[], manual:boolean, explicit:boolean) => (await db.query<{saved:boolean}>(
      'select save_team_title_hierarchy($1,$2,$3,$4::uuid[],$5,$6) saved',
      [workspace.id,version,JSON.stringify(catalog.map(({id,name})=>[id,name])),order,manual,explicit])).rows[0].saved
    const order=[...local.map(row=>row.id),...catalog.filter(row=>!local.some(option=>option.id===row.id)).map(row=>row.id)]
    assert.equal(await save(0,[foreign.id,...order.slice(1)],true,true),false)
    assert.equal(await save(0,[...order].reverse(),false,false),true)
    assert.equal(await save(0,order,true,true),true)
    assert.equal(await save(0,order.reverse(),false,true),false)
    assert.equal(await save(1,order,false,false),false)
    const {rows:[first]}=await db.query<{name:string}>('select name from team_directory_options where workspace_id=$1 and authority_rank=1',[workspace.id])
    assert.equal(first.name,'Coordinator')
    await db.query("update team_directory_options set name='Service coordinator' where id=$1",[local[0].id])
    const {rows:[renamed]}=await db.query<{authority_rank:number}>('select authority_rank from team_directory_options where id=$1',[local[0].id])
    assert.equal(renamed.authority_rank,1)
  } finally {await db.close()}
})
