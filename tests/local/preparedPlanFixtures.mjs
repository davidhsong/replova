import { createCipheriv, randomBytes, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const channelId='CLOCALPREP'
const teamId='TLOCALPREP'
const channel='replova-test'
const samples=[
  ['c41291d3-9f52-4c9d-8027-015c78171a20','SLACK-PLAN-REHEARSAL: The pickup board still showed an order after it was collected.'],
  ['c41291d3-9f52-4c9d-8027-015c78171a21','SLACK-PLAN-OWNER: The pickup board showed a ready order without a collection update.'],
]
const timing='At the next pickup handoff'
const reconciliationText='Pickup team: Starting with the afternoon shift, clear each collected order from the pickup board as soon as it leaves the counter. At handoff, check that no collected orders are still listed and report any mismatch to the shift lead.'

export const localSlackEnvironment = key => ({
  CONTEXT_SLACK_ENABLED:'true',CONTEXT_SLACK_TEST_TEAM:teamId,CONTEXT_SLACK_TEST_CHANNEL:channelId,
  SLACK_CLIENT_ID:'local-simulated-slack',SLACK_CLIENT_SECRET:'local-fixture-only',DASHBOARD_CONNECTOR_ENCRYPTION_KEY:key,
})

export async function seedPreparedPlanFixtures(client, actor, email, key) {
  const migration='supabase/migrations/078_dashboard_prepared_plan.sql'
  const {rows:[{applied}]}=await client.query("select exists(select from information_schema.columns where table_schema='public' and table_name='dashboard_cases' and column_name='prepared_plan') as applied")
  if (!applied) await client.query(readFileSync(migration,'utf8'))
  const workspace='c41291d3-9f52-4c9d-8027-015c78171a22'
  const {rowCount}=await client.query('select id from business_workspaces where id=$1',[workspace])
  if (rowCount) return
  await client.query('begin')
  try {
    await client.query("insert into business_workspaces(id,account_id,name) select $1,id,'Slack Plan Sandbox' from accounts where owner_email=$2",[workspace,email])
    const {rows:[{site}]}=await client.query("select dashboard_add_location($1,$2,'Pickup Test Counter','America/Los_Angeles',5,true) as site",[workspace,actor])
    const {rows:[{id:placard}]}=await client.query("insert into tap_placards(location_id,placement) values($1,'Pickup board') returning id",[site])
    const version=randomUUID()
    const iv=randomBytes(12)
    const cipher=createCipheriv('aes-256-gcm',Buffer.from(key,'base64'),iv)
    cipher.setAAD(Buffer.from(['slack',workspace,site,version].join(':')))
    const token=Buffer.concat([iv,cipher.update('simulated-slack-token'),cipher.final(),cipher.getAuthTag()]).toString('base64')
    await client.query(`insert into dashboard_slack_sources(workspace_id,location_id,channel_id,channel_name,team_name,token,version,synced_at,team_id)
      values($1,$2,$3,$4,'Simulated Slack workspace',$5,$6,now(),$7)`,[workspace,site,channelId,channel,token,version,teamId])
    for (const [id,comment] of samples) {
      await client.query("insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status) values($1,$2,$3,2,$4,false,'ready')",[id,site,placard,comment])
      await client.query("select dashboard_case_action($1,$2,$3,$4,'investigate',0,'','')",[workspace,actor,site,id])
    }
    await client.query('commit')
  } catch (error) { await client.query('rollback'); throw error }
}

export function simulatePreparedPlan(input) {
  const comments=input.evidence.map(record=>record.comment).join(' ')
  const task={kind:'task', recommendation:'Check how ready orders are called',
    reason:'One guest said the order was ready but they did not hear it called. A single report warrants a quick check and does not meet Harborleaf’s threshold of three independent reports in 45 minutes.',
    role:'Shift lead',timing,instruction:'1. Ask the counter team how they announce a ready order and handle a missed call.\n2. Observe the next pickup and confirm the customer sees or hears the ready notice.\n3. Record any missed notices and share a simple correction at handoff.',
    followUp:'Record whether the next ready notice reached the guest. Track any repeats before escalating to a formal review.',message:'',
    sourceIndices:input.sources.filter(s=>s.label==='Harborleaf Service Policy').map(s=>s.index),
  }
  if (input.slackChannel==='#'+channel && /SLACK-PLAN-(?:REHEARSAL|OWNER)/.test(comments)) return {
    ...task,kind:'slack',recommendation:'Ask the pickup team to clear collected orders from the board',
    reason:'The report identifies a specific pickup board handoff issue. The authorized shift channel reaches the team that updates the board.',
    message:comments.includes('SLACK-PLAN-REHEARSAL')?reconciliationText:
      'Pickup team: Please update the pickup board as each ready order is collected. At the next handoff, compare the board with the remaining orders and flag any mismatch to the shift lead.',
    followUp:'At the next handoff, confirm the board matches the remaining orders and record any mismatches in the issue.',sourceIndices:[],
  }
  if (/IPHONE-NFC-01/.test(comments)) return task
  return { ...task,kind:'monitor',recommendation:'Check for another report at the next handoff',
    reason:'The local simulation has limited evidence for this sample. Review the linked report and collect one observation before changing the process.',
    instruction:'1. Review the linked report.\n2. Observe the related process at the next handoff.\n3. Log what happened and note whether another report describes the same problem.',
    followUp:'Record the observation and check whether the feedback warrants a corrective task.',sourceIndices:[],
  }
}

export function localSlackAdapter(data) {
  const file=path.join(data,'simulated-slack-posts.json')
  const messages=()=>existsSync(file)?JSON.parse(readFileSync(file,'utf8')):[]
  return async (req,res,url,read,json)=>{
    if (req.headers.authorization!=='Bearer simulated-slack-token') return json(res,200,{ok:false,error:'invalid_auth'})
    if (req.method==='GET'&&url.pathname==='/slack/api/conversations.history'&&url.searchParams.get('channel')===channelId)
      return json(res,200,{ok:true,messages:messages().slice().reverse()})
    if (req.method!=='POST'||url.pathname!=='/slack/api/chat.postMessage') return json(res,404,{ok:false})
    const post=JSON.parse(await read(req))
    if (post.channel!==channelId) return json(res,200,{ok:false,error:'channel_not_found'})
    const recorded=messages()
    const ts=Math.floor(Date.now()/1000)+'.'+String(recorded.length+1).padStart(6,'0')
    recorded.push({ts,channel:post.channel,text:post.text,blocks:post.blocks,bot_id:'simulated-replova-bot'})
    writeFileSync(file,JSON.stringify(recorded,null,2))
    console.log('Simulated Slack delivery:',ts)
    // Record the first rehearsal delivery while losing the acknowledgement. History must resolve it without another post.
    if (post.text===reconciliationText) return json(res,502,{ok:false})
    return json(res,200,{ok:true,ts,channel:channelId})
  }
}
