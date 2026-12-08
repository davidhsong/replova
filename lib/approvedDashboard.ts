import 'server-only'
import { dashboardOwnership } from '@/lib/dashboardOwnership'
import {cookies} from 'next/headers'
import { teamDirectory } from '@/lib/workspaceTeam'
import { checked } from '@/lib/pilot/access'
import { PLAN_ORDER } from '@/lib/pricing'
import { type RunState, statusText } from '@/lib/pilot/workflow'
import { dashboardCommerce } from '@/lib/dashboardCommerce'
import { slackConfigured } from '@/lib/dashboardSlack'
import { calendarSettings } from '@/lib/contextCalendar'
import { contextDependencies, contextLink, contextSettings, unavailableContext } from '@/lib/workspaceContext'
import { getGoogleBusinessAvailability } from './googleBusinessFeature'
import { isYouTubeOAuthConfigured } from './youtubeOAuth'
import { homebaseEnabled } from './contextHomebase'

export async function approvedScope() {
  const owner = await dashboardOwnership()
  const selected=(await cookies()).get('replova-approved-workspace')?.value
  const workspace=owner.workspaces.find(w=>w.id===selected)??owner.workspace
  const locations = owner.restaurants.filter(l => l.workspace_id === workspace.id && l.active)
  const labels = Object.fromEntries(locations.map(site => [site.id,
    site.name === 'All locations' || locations.some(other => other.id !== site.id && other.name === site.name)
      ? site.name + ' (' + site.id + ')' : site.name]))
  return { ...owner, workspace, locations, labels, ids: locations.map(l => l.id) }
}

async function pages<T>(query: (start:number,end:number)=>PromiseLike<{data:T[]|null;error:unknown}>) {
  const rows:T[] = []
  for(let start=0;;start+=500) {
    const page=checked(await query(start,start+499)) ?? []
    rows.push(...page)
    if(page.length<500) return rows
  }
}

const connectors=['Slack','Homebase','Google Drive','Gmail','Google Calendar','Google Business Profile','YouTube','Microsoft Teams','Outlook','Discord','iMessage']
const defaultRules={message:true,task:true,reminder:true,quote:true,booking:true,schedule:true,policy:true}
const planDescriptions={
  starter:'Customer feedback and issue tracking.',
  growth:'Adds shared workflows and team approvals.',
  agency:'Adds multi-location oversight and reporting.',
}
type CaseLog={at:string;who:string;msg:string;action?:string}
type Mention={name?:string}
export async function approvedSnapshot(scope:Awaited<ReturnType<typeof approvedScope>>) {
  const {admin,user,account,workspace,labels}=scope
  const billing=await dashboardCommerce(account,workspace.id)
  const operational=billing.commerce.status!=='ended'&&(billing.commerce.status!=='unknown'||!account.stripe_customer_id)
  const locations=operational?scope.locations:[]
  const ids=locations.map(l=>l.id)
  const [prefs,messages,roster,devices,submissions,cases,legacy,oldMessages] = await Promise.all([
    pages((a,b)=>admin.from('dashboard_preferences').select('setting,value').eq('workspace_id',workspace.id).eq('user_id',user.id).order('setting').range(a,b)),
    operational?pages((a,b)=>admin.from('dashboard_chat_messages').select('id,location_id,message,created_at').eq('workspace_id',workspace.id).eq('user_id',user.id).order('created_at').order('id').range(a,b)):[],
    operational?teamDirectory(scope):[],
    ids.length?pages((a,b)=>admin.from('tap_placards').select('id,location_id,device_name,product_type,placement,created_at,revoked_at').in('location_id',ids).order('id').range(a,b)):[],
    ids.length?pages((a,b)=>admin.from('tap_feedback').select('id,location_id,placard_id,rating,comment,themes,praise_themes,created_at,urgent').in('location_id',ids).eq('is_test',false).order('id').range(a,b)):[],
    ids.length?pages((a,b)=>admin.from('dashboard_cases').select('*,dashboard_internal_tasks(dashboard_deliveries(status,provider_reference),context_calendar_deliveries(status,provider_link))').in('location_id',ids).order('id').range(a,b)):[],
    ids.length?pages((a,b)=>admin.from('issue_playbooks').select('id,location_id,theme,snapshot,state,owner_context,owner_verification,category_id,created_at,revision').in('location_id',ids).eq('is_test',false).is('archived_at',null).order('id').range(a,b)):[],
    operational?pages((a,b)=>admin.from('assistant_turns').select('id,conversation_id,question,answer,created_at,dependencies:evidence->dependencies,assistant_conversations!inner(user_id,workspace_id,location_id,location_ids,archived)').eq('assistant_conversations.workspace_id',workspace.id).eq('assistant_conversations.user_id',user.id).eq('assistant_conversations.archived',false).eq('status','complete').order('created_at').order('id').range(a,b)):[],
  ])
  const pref=Object.fromEntries(prefs.map(p=>[p.setting,p.value]))
  const name=pref.profile?.name || roster.find(p=>p.is_workspace_owner)?.display_name || account.owner_email
  const feedbackById=new Map(submissions.map(f=>[f.id,f]))
  const slack=ids.length&&slackConfigured(workspace.id)?checked(await admin.from('dashboard_slack_sources').select('location_id,channel_name,team_name,synced_at,sync_error,records,version').eq('workspace_id',workspace.id).in('location_id',ids)
    .eq('team_id',process.env.CONTEXT_SLACK_TEST_TEAM!).eq('channel_id',process.env.CONTEXT_SLACK_TEST_CHANNEL!))??[]:[]
  const links=new Map<string,string[]>()
  function link(feedback:string,id:string){links.set(feedback,[...links.get(feedback)??[],id])}
  const [context, calendar, invalid] = await Promise.all([
    contextSettings(scope),
    calendarSettings(admin,workspace.id),
    unavailableContext(scope, [
      ...messages.map(m => contextDependencies(m.message?.reply?.contextDependencies)),
      ...oldMessages.map(m => contextDependencies(m.dependencies)),
      ...cases.map(row => contextDependencies(row.context_dependencies)),
    ]),
  ])
  const contextTitles = new Map([...context.drive.records,...context.gmail.records,...context.slackRecords,...context.calendarRecords].map(record=>[record.id,record.title]))
  const issueRows=cases.map(row=>{
    const f=feedbackById.get(row.feedback_id)
    if(f)link(f.id,row.id)
    const time=pref['time-estimate:'+row.id]
    const source=slack.find(s=>s.location_id===row.location_id&&!s.sync_error&&s.synced_at)
    const refs=contextDependencies(row.context_dependencies)
    const sourceChanged=invalid(refs)
    const canSend=source && refs.every(ref=>context.slackRecords.some(record=>record.id===ref.id && record.slack_grant===source.version))
    const calendarAllowed=calendar.selected && refs.every(ref=>context.calendarRecords.some(record=>record.id===ref.id && record.calendar_grant===calendar.selected!.id))
    const prepared=row.prepared_plan
    const preparedDestinationChanged=prepared?.kind==='slack'&&(!canSend||prepared.grant!==source.version)
    const calendarDelivery=row.dashboard_internal_tasks?.context_calendar_deliveries
    return {id:row.id,locationId:row.location_id,loc:labels[row.location_id],stage:row.stage==='inspect'&&row.activity.at(-1)?.action==='reject'?'rejected':row.stage,title:row.title,
      prepared,preparedDestinationChanged,
      channel:canSend&&(!prepared||prepared.kind==='slack'&&!preparedDestinationChanged)?source.team_name+' / #'+source.channel_name.replace(/^#/,''):undefined,grant:canSend?source.version:undefined,delivery:row.dashboard_internal_tasks?.dashboard_deliveries || (calendarDelivery&&{...calendarDelivery,provider:'calendar'}),
      calendar:calendarAllowed&&!prepared?{id:calendar.selected!.id,title:calendar.selected!.title,timezone:calendar.selected!.timezone}:null,
      contextPlan:refs.length>0,sourceChanged,
      citations:sourceChanged?[]:refs.flatMap(ref=>contextTitles.has(ref.id)?[{label:contextTitles.get(ref.id),href:contextLink(ref)}]:[]),
      sources:(source?.records??[]).filter((m:{body:string})=>row.title.length>=4&&m.body.toLowerCase().includes(row.title.toLowerCase())).map((m:{at:number;body:string})=>({
        key:source?.version+'-'+m.at,app:'Slack',title:'Channel message',origin:source?.channel_name,at:m.at,body:m.body,available:true,fresh:'Recorded excerpt'})),
      sev:f?.urgent?'Urgent':'Medium',cat:row.title,summary:f?.comment||row.title,cause:'No contributing factor confirmed.',
      draft:sourceChanged&&row.stage==='plan'?'':row.instruction,due:row.timing||'Awaiting owner review',owner:name,kind:'staff',icon:'layers-3',tone:'blue',
      created:Date.parse(row.created_at),updated:Date.parse(row.updated_at),version:row.version,
      log:(row.activity as CaseLog[]).map(e=>({...e,at:Date.parse(e.at)})),followups:[],trail:[],timeEstimate:time,
      minutes:time?Math.max(0,time.manual-time.assisted):0}
  })
  const legacyIssues=legacy.map(row=>{
    const state=row.state as RunState
    const description=row.category_id?row.owner_context:statusText(state)
    for(const e of row.snapshot?.evidence??[])if(feedbackById.get(e.id)?.location_id===row.location_id)link(e.id,row.id)
    const verified=row.category_id?!!row.owner_verification:!!state.resolved
    const stage=verified?'verified':state.appointment&&!row.category_id?'booking':'inspect'
    return {id:row.id,legacy:true,locationId:row.location_id,loc:labels[row.location_id],stage,title:row.theme,
      sev:'Medium',cat:row.theme,summary:description||row.theme,cause:'No contributing factor confirmed.',
      draft:row.category_id?row.owner_context:state.notes||'',due:'',owner:name,kind:'staff',icon:'layers-3',tone:'blue',
      created:Date.parse(row.created_at),updated:Date.parse(row.owner_verification?.at||row.created_at),
      log:[{at:Date.parse(row.created_at),who:'Replova',msg:'Saved issue evidence.'}],followups:[],trail:[],minutes:0}
  })
  const issues=[...issueRows,...legacyIssues]
  const issueLocations=new Map(issues.map(i=>[i.id,i.locationId]))
  const locationId=pref.location
  const removed = { heading: 'Source unavailable', body: 'A selected source changed or was removed. Ask again using current sources.', ids: [] }
  const googleBusiness = getGoogleBusinessAvailability()
  const youtube = isYouTubeOAuthConfigured()
  const state={name:workspace.name,locs:locations.map(l=>labels[l.id]),clock:Date.now(),issues,
    profile:{name,email:account.owner_email,logos:pref.logo?[pref.logo]:[]},
    team:[[name,'Owner'],...roster.filter(p=>!p.is_workspace_owner).map(p=>[p.display_name,p.job_title||'Team member'])],
    settings:{timezone:locations[0]?.pilot_timezone||'UTC',level:'Review only',rules:defaultRules,limit:0,
      alerts:true,failures:true,updates:true,private:true,retention:'90 days',...pref.preferences,...pref.privacy,...pref.autonomy,hourlyRate:pref['hourly-rate']},
    devices:devices.map(d=>({id:d.id,publicToken:d.id,locationId:d.location_id,loc:labels[d.location_id],area:d.placement,
      name:d.device_name||d.placement||'Device',type:d.product_type==='Dot'?'Sticker':'Placard',created:Date.parse(d.created_at),revokedAt:d.revoked_at,
      state:d.revoked_at?(Date.parse(d.revoked_at)===pref['archived-device:'+d.id]?'Archived':'Inactive'):'Active'})),
    feedback:submissions.map(f=>({id:f.id,locationId:f.location_id,loc:labels[f.location_id],device:f.placard_id,body:f.comment,rating:f.rating,
      at:Date.parse(f.created_at),originalIssues:links.get(f.id)??[],
      issues:[...new Set([...(links.get(f.id)??[]),...(pref['associations:'+f.id]??[]).filter((id:string)=>issueLocations.get(id)===f.location_id)])],
      tags:[...new Set<string>(([...f.themes??[],...f.praise_themes??[]] as Mention[]).flatMap(t=>t.name?[t.name]:[]))],flag:pref['flag:'+f.id]===true})),
    cons:Object.fromEntries(connectors.map(n=>[n,n==='Google Drive' ? context.drive : n==='Gmail' ? context.gmail : n==='Google Calendar' ? calendar :
      n==='Google Business Profile' ? {status:googleBusiness.enabled?'Disconnected':'Unavailable',
        href:googleBusiness.enabled?'/api/auth/google':undefined,message:googleBusiness.message} :
      n==='YouTube' ? {status:youtube?'Manage':'Unavailable',href:youtube?'/dashboard/youtube':undefined} :
      n==='Homebase'&&homebaseEnabled(workspace.id)?{
        status:ids.includes(pref['homebase-schedule']?.site)?'Connected':'Disconnected', configured:true,
        location:ids.includes(pref['homebase-schedule']?.site)?pref['homebase-schedule'].location.name:'',
        sync:ids.includes(pref['homebase-schedule']?.site)?Date.parse(pref['homebase-schedule'].syncedAt):null, sources:[],
      }:n==='Slack'&&slackConfigured(workspace.id)?{
      status:slack.some(s=>s.sync_error)?'Error':slack.length?'Connected':'Disconnected',sources:slack.map(s=>labels[s.location_id]+' · '+s.channel_name),
      grants:slack.map(s=>({location:s.location_id,label:labels[s.location_id],channel:s.channel_name,version:s.version,error:s.sync_error})),
      sync:Math.max(0,...slack.filter(s=>s.synced_at).map(s=>Date.parse(s.synced_at))),workspace:slack[0]?.team_name||''}:{status:'Unavailable',sources:[],sync:null}])),notices:[],
    chatViews:prefs.filter(p=>p.setting==='chat-view:all'||p.setting.startsWith('chat-view:')&&ids.includes(p.setting.slice(10))).map(p=>({...p.value,location:labels[p.setting.slice(10)]||'All locations'})),
    memberIds:[null,...roster.filter(p=>!p.is_workspace_owner).map(p=>p.id)],
    chat:[...messages.filter(m=>!m.location_id||ids.includes(m.location_id)).map(m=>({...m.message,
      reply:invalid(contextDependencies(m.message?.reply?.contextDependencies)) ? removed : m.message.reply,
      id:m.id,at:m.message.sentAt??Date.parse(m.created_at),location:m.location_id?labels[m.location_id]:'All locations'})),
      ...oldMessages.flatMap(m=>{
        const thread=m.assistant_conversations as unknown as {location_id:string|null;location_ids:string[]}
        if(!thread||!thread.location_ids?.every(id=>ids.includes(id))||thread.location_id&&!ids.includes(thread.location_id))return []
        return [{id:m.id,thread:m.conversation_id,location:labels[thread.location_id??'']||'All locations',at:Date.parse(m.created_at),q:m.question,
          reply:invalid(contextDependencies(m.dependencies)) ? removed : {heading:'Workspace answer',body:m.answer,at:Date.parse(m.created_at),ids:[]}}]
      })].sort((a,b)=>a.at-b.at),
    costRecords:Object.fromEntries(issueRows.filter(i=>pref['cost-comparison:'+i.id]).map(i=>[i.id,pref['cost-comparison:'+i.id]])),
    commerce:billing.commerce}
  return {workspace:workspace.id,email:account.owner_email,workspaces:scope.workspaces.map(w=>({id:w.id,name:w.name})),
    unassigned:scope.restaurants.filter(l=>!l.workspace_id&&l.active).map(l=>({id:l.id,name:l.name})),
    theme:pref.theme==='light'?'light':'dark',location:labels[locationId]||'All locations',
    locations:locations.map(l=>({id:l.id,name:labels[l.id]})),plans:PLAN_ORDER.map(id=>({id,name:{starter:'Starter',growth:'Growth',agency:'Scale'}[id],description:planDescriptions[id],monthly:billing.rates[id],offerMonthly:{starter:29,growth:79,agency:149}[id]})),
    checkout:billing.checkout, portal:billing.portal,state}
}
