import 'server-only'
import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID} from 'node:crypto'
import type {approvedScope} from '@/lib/approvedDashboard'
import {checked} from '@/lib/pilot/access'
import {BASE_URL} from '@/lib/baseUrl'

type Scope=Awaited<ReturnType<typeof approvedScope>>
const redirectUri=BASE_URL+'/api/dashboard/connections/slack'
const scopes=['incoming-webhook','channels:history','groups:history','chat:write']
const digest=(token:string)=>createHash('sha256').update(token).digest('hex')
function key(){return Buffer.from(process.env.DASHBOARD_CONNECTOR_ENCRYPTION_KEY||'','base64')}
export function slackConfigured(){return !!process.env.SLACK_CLIENT_ID&&!!process.env.SLACK_CLIENT_SECRET&&key().length===32}
function encrypt(token:string,location:string){
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv)
  cipher.setAAD(Buffer.from('slack:'+location))
  return Buffer.concat([iv,cipher.update(token,'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64')
}
function decrypt(value:string,location:string){
  const data=Buffer.from(value,'base64'),cipher=createDecipheriv('aes-256-gcm',key(),data.subarray(0,12))
  cipher.setAAD(Buffer.from('slack:'+location));cipher.setAuthTag(data.subarray(-16))
  return Buffer.concat([cipher.update(data.subarray(12,-16)),cipher.final()]).toString('utf8')
}
export async function startSlack(scope:Scope,location:string){
  if(!slackConfigured()||!scope.ids.includes(location))throw Error('Slack is unavailable.')
  const state=randomBytes(32).toString('base64url')
  checked(await scope.admin.from('dashboard_connection_states').insert({digest:digest(state),user_id:scope.user.id,workspace_id:scope.workspace.id,location_id:location,expires_at:new Date(Date.now()+600000).toISOString()}))
  return {url:'https://slack.com/oauth/v2/authorize?'+new URLSearchParams({client_id:process.env.SLACK_CLIENT_ID!,scope:scopes.join(','),state,redirect_uri:redirectUri})}
}
export async function finishSlack(scope:Scope,state:string,code:string){
  if(!slackConfigured()||!state||!code)return false
  const grant=checked(await scope.admin.from('dashboard_connection_states').delete().eq('digest',digest(state)).eq('workspace_id',scope.workspace.id).eq('user_id',scope.user.id).gt('expires_at',new Date().toISOString()).select('location_id').maybeSingle())
  if(!grant||!scope.ids.includes(grant.location_id))return false
  const res=await fetch('https://slack.com/api/oauth.v2.access',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(12000),
    body:new URLSearchParams({client_id:process.env.SLACK_CLIENT_ID!,client_secret:process.env.SLACK_CLIENT_SECRET!,code,redirect_uri:redirectUri})})
  const data=await res.json()
  if(!res.ok||data.ok!==true||typeof data.access_token!=='string'||!scopes.every(s=>String(data.scope).split(',').includes(s))||
    typeof data.incoming_webhook?.channel!=='string'||!/^([CG])[A-Z0-9]+$/.test(data.incoming_webhook?.channel_id))return false
  checked(await scope.admin.from('dashboard_slack_sources').upsert({workspace_id:scope.workspace.id,location_id:grant.location_id,token:encrypt(data.access_token,grant.location_id),
    channel_id:data.incoming_webhook.channel_id,channel_name:data.incoming_webhook.channel,team_name:data.team.name,version:randomUUID(),synced_at:null,records:[],sync_error:false}))
  return syncSlack(scope,grant.location_id)
}
export async function syncSlack(scope:Scope,location:string){
  if(!scope.ids.includes(location))return false
  const db=scope.admin.from('dashboard_slack_sources')
  const row=checked(await db.select('token,channel_id,version').eq('workspace_id',scope.workspace.id).eq('location_id',location).maybeSingle())
  if(!row)return false
  const update=async(values:Record<string,unknown>)=>checked(await db.update(values).eq('workspace_id',scope.workspace.id).eq('location_id',location).eq('version',row.version).select('version').maybeSingle())
  try{
    const res=await fetch('https://slack.com/api/conversations.history?'+new URLSearchParams({channel:row.channel_id,limit:'15'}),{
      headers:{Authorization:'Bearer '+decrypt(row.token,location)},cache:'no-store',signal:AbortSignal.timeout(12000)})
    const data=await res.json()
    if(!res.ok||data.ok!==true||!Array.isArray(data.messages))throw Error('Slack did not confirm the read.')
    const records=data.messages.filter((m:{ts:string;text:string})=>/^\d+\.\d+$/.test(m.ts)&&typeof m.text==='string').map((m:{ts:string;text:string})=>({at:Number(m.ts)*1000,body:m.text.slice(0,1600)}))
    return !!await update({records,synced_at:new Date().toISOString(),sync_error:false})
  }catch{await update({sync_error:true});return false}
}
export async function disconnectSlack(scope:Scope,location:string){
  if(!scope.ids.includes(location))return false
  // Remove this location's grant and retained excerpts atomically. Other locations may share the Slack installation.
  return !!checked(await scope.admin.from('dashboard_slack_sources').delete().eq('workspace_id',scope.workspace.id).eq('location_id',location).select('location_id').maybeSingle())
}

export async function deliverSlack(scope:Scope,location:string,id:string){
  if(!scope.ids.includes(location))return false
  const db=scope.admin
  const issue=checked(await db.from('dashboard_cases').select('instruction').eq('id',id).eq('location_id',location).maybeSingle())
  if(!issue)return false
  const delivery=checked(await db.from('dashboard_deliveries').select('*').eq('issue_id',id).maybeSingle())
  if(!delivery)return false
  if(delivery.status==='confirmed')return true
  const source=checked(await db.from('dashboard_slack_sources').select('version,token,channel_id').eq('location_id',location).eq('workspace_id',scope.workspace.id).maybeSingle())
  if(!source||source.channel_id!==delivery.destination||source.version!==delivery.grant_version)return false
  const headers={Authorization:'Bearer '+decrypt(source.token,location)}
  const confirm=async(ts:string)=>!!checked(await db.from('dashboard_deliveries').update({status:'confirmed',provider_reference:ts}).eq('issue_id',id).select('issue_id').single())
  if(['uncertain','sending'].includes(delivery.status)){
    const res=await fetch('https://slack.com/api/conversations.history?'+new URLSearchParams({channel:source.channel_id,limit:'15'}),{headers,cache:'no-store',signal:AbortSignal.timeout(12000)})
    const history=await res.json()
    const message=history.ok&&history.messages?.find((m:{client_msg_id:string})=>m.client_msg_id===id)
    return message?.ts?confirm(message.ts):false
  }
  const claimed=checked(await db.from('dashboard_deliveries').update({status:'sending'}).eq('issue_id',id).in('status',['ready','failed']).select('issue_id').maybeSingle())
  if(!claimed)return false
  let state='uncertain'
  try{
    const response=await fetch('https://slack.com/api/chat.postMessage',{method:'POST',headers:{...headers,'Content-Type':'application/json'},signal:AbortSignal.timeout(12000),
      body:JSON.stringify({channel:source.channel_id,text:issue.instruction,client_msg_id:id,mrkdwn:false,parse:'none',unfurl_links:false,unfurl_media:false})})
    const receipt=await response.json()
    if(response.ok&&receipt.ok&&receipt.ts&&receipt.channel===source.channel_id)return await confirm(receipt.ts)
    if(['not_in_channel','channel_not_found','missing_scope','invalid_auth','ratelimited'].includes(receipt.error))state='failed'
  }catch{/* A lost acknowledgement must be reconciled against channel history. */}
  checked(await db.from('dashboard_deliveries').update({status:state}).eq('issue_id',id).eq('status','sending'))
  return false
}
