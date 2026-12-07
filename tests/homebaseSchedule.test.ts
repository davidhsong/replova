import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import * as schedule from '../lib/homebaseSchedule'
import { createDatabase } from './helpers/pilotDatabase'

const { homebaseLocation, homebaseSnapshot, scheduleEvidence, scheduleFollowUp }=schedule
const site='7170de00-69ce-4280-854c-ba19c7325401'
const owner=site.replace('5401','5001')
const selected={
  site, location:homebaseLocation({uuid:'7170de00-69ce-4280-854c-ba19c7325499',name:'West Store',time_zone:'America/Los_Angeles'})!,
  from:'2026-12-05T00:00:00.000Z',through:'2026-12-07T00:00:00.000Z',syncedAt:'2026-12-05T23:30:00.000Z',leadRole:'Shift lead',
}
const employees=[
  {id:1,first_name:'Mira',last_name:'Vale',email:'private@example.invalid',phone:'555-0000',job:{default_role:'Shift lead',pin:'1234',wage_rate:123,payroll_id:'payroll'}},
  {id:2,first_name:'Jules',last_name:'Reed',job:{roles:[{name:'Shift lead',wage_rate:321}]}},
]
const shift={id:11,user_id:1,role:'Shift lead',start_at:'2026-12-05T13:00:00-08:00',end_at:'2026-12-05T17:00:00-08:00',
  updated_at:'2026-12-05T21:00:00Z',published:true,scheduled:true,open:false,wage_rate:123,timecard_id:88,note:{text:'private shift note'}}
const at='2026-12-05T14:34:00-08:00', now=Date.parse(selected.syncedAt)

test('Published Homebase coverage excludes private fields and handles edits, deletions, overlap and freshness', () => {
  const updated={...shift,start_at:'2026-12-05T14:00:00-08:00',updated_at:'2026-12-05T21:15:00Z'}
  const build=(shifts:Record<string,unknown>[])=>homebaseSnapshot(selected,employees,shifts)
  const snapshot=build([updated,shift,{...shift,id:12,open:true},{...shift,id:13,scheduled:false}])
  assert.equal(snapshot.shifts.length,1)
  assert.equal(snapshot.shifts[0].start,'2026-12-05T22:00:00.000Z')
  assert.doesNotMatch(JSON.stringify(snapshot),/private|phone|wage|payroll|timecard|1234/)
  const report={site,at}
  const single=scheduleEvidence(snapshot,report,now)
  assert.equal(single?.status,'scheduled')
  assert.match(single!.text,/Mira Vale.*2:00.*5:00.*does not establish attendance/)
  assert.match(single!.text,/Last successful Homebase sync/)
  assert.equal(scheduleEvidence(snapshot,{site:'other store',at},now),null)
  assert.equal(scheduleEvidence(snapshot,report,now+13*60*60*1000)?.status,'stale')
  assert.equal(scheduleEvidence(build([]),report,now)?.status,'none')
  assert.equal(scheduleEvidence(build([shift,{...updated,published:false}]),report,now)?.status,'none')
  assert.equal(scheduleEvidence(build([shift,{...shift,id:14,user_id:2}]),report,now)?.status,'overlap')
})

test('A synthetic pickup report and matching schedule prepare an owner-reviewed internal task', async () => {
  const db=await createDatabase(78)
  try {
    const seed=(await readFile('tests/sql/feedbackFlowDemo.sql','utf8'))
      .replace('provision_replova_account_workspace(', 'provision_replova_account_workspace_internal(')
    await db.exec(seed)
    const location=(await db.query<{ workspace_id:string }>('update restaurants set active=true where id=$1 returning workspace_id',[site])).rows[0]
    const report=(await db.query<{ id:string; created_at:Date }>(
      "update tap_feedback set comment='Synthetic pickup order was handed to the wrong guest.',created_at=$2 where id=(select id from tap_feedback where location_id=$1 and not is_test limit 1) returning id,created_at",
      [site,at])).rows[0]
    const snapshot=homebaseSnapshot(selected,employees,[shift])
    const evidence=scheduleEvidence(snapshot,{site,at:new Date(report.created_at).toISOString()},now)!
    assert.equal(evidence.status,'scheduled')
    assert.match(evidence.text,/West Store.*Mira Vale/)
    const { draft,timing,...plan }=scheduleFollowUp(evidence)
    assert.equal(plan.role,'Shift lead')
    assert.match(plan.reason,/customer report warrants.*handoff/i)
    const issue=(await db.query<{ id:string }>(
      "select dashboard_case_action($1,$2,$3,$4,'investigate',0,'','') id",
      [location.workspace_id,owner,site,report.id])).rows[0].id
    assert.ok(issue)
    const args=[location.workspace_id,owner,site,issue]
    const saved=await db.query<{ id:string }>('select dashboard_save_prepared_plan($1,$2,$3,$4,0,$5,$6,$7,$8) id',
      [...args,draft,timing,JSON.stringify({...plan,kind:'task',homebaseSync:snapshot.syncedAt}), '[]'])
    assert.equal(saved.rows[0].id,issue)
    assert.equal((await db.query('select * from dashboard_internal_tasks where issue_id=$1',[issue])).rows.length,0)
    await db.query("select dashboard_case_action($1,$2,$3,$4,'approve',1,'','')",args)
    const tasks=await db.query<{ instruction:string }>('select instruction from dashboard_internal_tasks where issue_id=$1',[issue])
    assert.equal(tasks.rows.length,1)
    assert.match(tasks.rows[0].instruction,/Confirm who handled the shift/)
    assert.equal((await db.query('select * from dashboard_deliveries where issue_id=$1',[issue])).rows.length,0)
  } finally {
    await db.close()
  }
})

test('Homebase sync uses the selected location, completes pagination and preserves a snapshot on failure', async () => {
  const workspace='pilot-workspace'
  const exports={} as {
    syncHomebase:(scope:unknown,site:string,remote:string,role:string,expectedSync?:string)=>Promise<void>
    homebaseSaved:(scope:unknown)=>Promise<schedule.HomebaseSnapshot|null>
  }
  const { outputText }=ts.transpileModule(await readFile('lib/contextHomebase.ts','utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  })
  let saved:null | schedule.HomebaseSnapshot=null
  let fail=false
  const calls:string[]=[]
  const query={
    select:()=>query, match:()=>query, eq:()=>query,
    maybeSingle:async()=>({data:saved?{value:saved}:null}),
    insert:async ({value}:{value:schedule.HomebaseSnapshot})=>{saved=value;return {data:null}},
    update:({value}:{value:schedule.HomebaseSnapshot})=>{saved=value;return query},
  }
  vm.runInNewContext(outputText,{
    exports,URL,URLSearchParams,AbortSignal,
    require:(name:string)=>({
      'server-only':{},'./homebaseSchedule':schedule,
      './pilot/access':{checked:({data}:{data:unknown})=>data},
    })[name],
    process:{env:{CONTEXT_HOMEBASE_ENABLED:'true',CONTEXT_HOMEBASE_WORKSPACE:workspace,CONTEXT_HOMEBASE_API_KEY:'fixture-key'}},
    fetch:async (url:URL,options:RequestInit)=>{
      assert.equal(url.origin,'https://api.joinhomebase.com')
      assert.equal(options.redirect,'error')
      assert.deepEqual({...options.headers},{Authorization:'Bearer fixture-key',Accept:'application/vnd.homebase-v1+json'})
      calls.push(url.pathname+' '+url.searchParams.get('page'))
      if(url.pathname==='/locations')return Response.json([{uuid:selected.location.id,name:'West Store',time_zone:'America/Los_Angeles'}])
      assert.ok(url.pathname.startsWith('/locations/'+selected.location.id+'/'))
      if(url.pathname.endsWith('/employees'))return Response.json(employees)
      if(fail)return new Response(null,{status:503})
      return url.searchParams.get('page')==='1'
        ? Response.json([{...shift,id:10,open:true}],{headers:{link:'<https://api.joinhomebase.com/next>; rel="next"'}})
        : Response.json([shift])
    },
  })
  const scope={workspace:{id:workspace},user:{id:owner},ids:[site],admin:{from:()=>query}}
  await exports.syncHomebase(scope,site,selected.location.id,'Shift lead')
  const reply=await exports.homebaseSaved(scope) as schedule.HomebaseSnapshot
  assert.equal(reply.location.timezone,'America/Los_Angeles')
  assert.equal(reply.shifts[0].id,11)
  assert.ok(calls.some(call=>call.endsWith('/shifts 2')))
  fail=true
  await assert.rejects(exports.syncHomebase(scope,site,selected.location.id,'Shift lead',reply.syncedAt),/did not confirm/)
  assert.equal(saved,reply)
  assert.equal(await exports.homebaseSaved({...scope,workspace:{id:'wrong-workspace'}}),null)
})
