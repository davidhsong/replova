import { buildIssuePlan, planSlackDestination, reviseIssuePlan } from '@/lib/dashboardIssuePlan'
import { cookies } from 'next/headers'
import { createClient } from '@/utils/supabase/server'
import { approvedScope, approvedSnapshot } from '@/lib/approvedDashboard'
import { isTrustedBrowserMutation } from '@/lib/browserMutation'
import { checked } from '@/lib/pilot/access'
import { isUuid } from '@/lib/playbook'
import {getPlanLimits} from '@/lib/planLimits'
import { getStripe } from '@/lib/stripe'
import { BASE_URL } from '@/lib/baseUrl'
import { dashboardStripeMode, resolveDashboardCatalog } from '@/lib/dashboardCommerce'
import { billingDecision,chooseDashboardPlan } from '@/lib/dashboardSubscription'
import { purchaseCustomer,walletChange } from '@/lib/dashboardWallet'
import {dashboardQuestion} from '@/lib/dashboardQuestion'
import {accountCanActivateNewLocations} from '@/lib/accountEntitlements'
import {startSlack,syncSlack,disconnectSlack,deliverSlack,slackConfigured} from '@/lib/dashboardSlack'
import { contextDependencies, inspectContext } from '@/lib/workspaceContext'
import { ConnectorError, hashContext } from '@/lib/contextDrive'
import { calendarSelection, calendarTimes, deliverCalendar } from '@/lib/contextCalendar'
import { homebaseEnabled, homebaseLocations, homebaseSaved, syncHomebase } from '@/lib/contextHomebase'

const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const bad=(message='Review the values and try again.')=>json({error:message},400)
const stale=()=>json({error:'The record changed or is unavailable. Reload to review its current state.'},409)
export async function GET(req:Request){
  const scope=await approvedScope()
  const session=new URL(req.url).searchParams.get('session')
  if(session)return session===scope.workspace.id?json({authenticated:true}):stale()
  if(new URL(req.url).searchParams.get('workspace')!==scope.workspace.id)return stale()
  return json(await approvedSnapshot(scope))
}

export async function POST(req:Request){
  if(!isTrustedBrowserMutation(req,true))return json({error:'Invalid origin.'},403)
  if(!req.headers.get('content-type')?.startsWith('application/json'))return bad()
  const raw=await req.text()
  if(raw.length>250000)return bad('The request is too large.')
  let body
  try{body=JSON.parse(raw)}catch{return bad()}
  if(!body||typeof body!=='object'||!body.fields||typeof body.fields!=='object')return bad()
  const scope=await approvedScope()
  const {workspace,user,admin,account,locations}=scope
  if(body.workspace!==workspace.id)return stale()
  const {action,fields}=body
  const text=(key:string,limit:number)=>typeof fields[key]==='string'?fields[key].trim().slice(0,limit):''
  const num=(key:string,max:number)=>{const v=Number(text(key,32));return text(key,32)&&Number.isFinite(v)&&v>=0&&v<=max?v:null}
  const loc=locations.find(l=>l.id===body.location)
  const id=isUuid(body.id)?body.id:null
  const pref=async(setting:string,value:unknown)=>{
    checked(await admin.from('dashboard_preferences').upsert({workspace_id:workspace.id,user_id:user.id,setting,value},{onConflict:'workspace_id,user_id,setting'}).select('setting').single())
    return json({saved:true})
  }
  if(action==='logout'){
    const {error}=await createClient(await cookies()).auth.signOut({scope:'local'})
    return error?json({error:'Sign-out failed. Try again.'},503):json({saved:true})
  }
  if(action==='switch-business'&&scope.workspaces.some(w=>w.id===fields.target)){
    const jar=await cookies()
    jar.set('replova-approved-workspace',fields.target,{httpOnly:true,sameSite:'lax',secure:new URL(req.url).protocol==='https:',path:'/'})
    return json({saved:true})
  }
  if(['select-plan','checkout','wallet','membership'].includes(action)&&!dashboardStripeMode())
    return json({error:'Billing is unavailable until the payment provider is connected.'},503)
  if(action==='select-plan'){
    try{return json({url:await chooseDashboardPlan(account,fields.plan,fields.request)})}
    catch{return bad('The plan could not be confirmed with the billing provider.')}
  }
  if(action==='wallet'){
    try{return json(await walletChange(account,fields))}
    catch{return bad('The payment method could not be confirmed. Reload Billing and try again.')}
  }
  if(action==='membership'&&['later','keep','refund'].includes(fields.choice)){
    try{return json(await billingDecision(account,fields.choice,text('version',500)))}
    catch(e){return bad(e instanceof Error && !('type' in e)?e.message:'The billing provider could not confirm the operation.')}
  }
  if(action==='delete-chat'&&(loc||body.location===null)&&(fields.thread==='original'||isUuid(fields.thread))){
    const deleted=checked(await admin.rpc('dashboard_delete_chat',{w:workspace.id,actor:user.id,site:loc?.id??null,chat:fields.thread}))
    return deleted?json({deleted:true}):stale()
  }
  if(!['checkout','theme'].includes(action)&&!await accountCanActivateNewLocations(account))
    return json({error:'Active membership is required.'},403)
  if(action==='connect'&&fields.app==='Slack'&&loc)
    return slackConfigured(workspace.id)?json(await startSlack(scope,loc.id)):bad('Slack is unavailable.')
  if(action==='sync-connector'&&fields.app==='Slack'&&loc)
    return await syncSlack(scope,loc.id)?json({saved:true}):bad('Slack did not confirm synchronization. Review the channel permissions and retry.')
  if(action==='confirm-disconnect'&&fields.app==='Slack'&&loc)
    return await disconnectSlack(scope,loc.id)?json({saved:true}):stale()
  if(action==='theme'&&['light','dark'].includes(fields.value))return pref('theme',fields.value)
  if(action==='select-location'&&(loc||body.location===null))return pref('location',loc?.id??null)
  if(['homebase-locations','homebase-select','homebase-sync'].includes(action)){
    if(!homebaseEnabled(workspace.id))return json({error:'Homebase is unavailable.'},503)
    try{
      if(action==='homebase-locations')return json({locations:await homebaseLocations(scope)})
      if(action==='homebase-select'&&loc){
        await syncHomebase(scope,loc.id,text('remote',80),text('leadRole',100))
        return json({saved:true})
      }
      const saved=await homebaseSaved(scope)
      if(action!=='homebase-sync'||!saved)return bad('Select a Homebase location first.')
      await syncHomebase(scope,saved.site,saved.location.id,saved.leadRole,saved.syncedAt)
      return json({saved:true})
    }catch{return json({error:'Homebase could not confirm the schedule. Check access and try again.'},503)}
  }
  if(action==='question'&&isUuid(fields.turn)&&(fields.thread==='original'||isUuid(fields.thread))&&text('q',4000)&&(loc||body.location===null)){
    const answer=await dashboardQuestion(scope,fields.turn,fields.thread,loc?.id??null,text('q',4000),req,
      isUuid(fields.issue)?fields.issue:undefined,text('title',85),isUuid(fields.contextIssue)?fields.contextIssue:undefined)
    return json({answer})
  }
  if(action==='chat-view'&&(loc||body.location===null)&&(fields.thread==='original'||isUuid(fields.thread))&&(!fields.issue||isUuid(fields.issue)))
    return pref('chat-view:'+(loc?.id??'all'),{thread:fields.thread,issue:fields.issue||''})
  if(['member','role'].includes(action)&&['Manager','Shift lead'].includes(fields.role)){
    if(action==='member'&&text('name',120).length>=2){
      const saved=checked(await admin.from('playbook_people').insert({workspace_id:workspace.id,display_name:text('name',120),job_title:fields.role,department:'Operations',created_by:user.id}).select('id').single())
      return json(saved)
    }
    if(action==='role'&&isUuid(fields.member)){
      const saved=checked(await admin.from('playbook_people').update({job_title:fields.role}).eq('workspace_id',workspace.id).eq('id',fields.member).eq('is_workspace_owner',false).eq('active',true).select('id').maybeSingle())
      return saved?json(saved):stale()
    }
  }
  if(action==='chat'){
    const m=fields.message
    if(!m||!isUuid(m.id)||(!isUuid(m.thread)&&m.thread!=='original')||(!loc&&body.location!==null)||
       typeof m.q!=='string'||!m.q.trim()||m.q.length>4000||!m.reply||typeof m.reply.body!=='string'||
       !Array.isArray(m.reply.trace?.steps)||!Array.isArray(m.reply.trace?.evidence)||
       m.reply.trace.evidence.some((r:{action:unknown})=>!r||!['brief-period','issue','issue-status','integration','brief-record','ask-savings','saving-entry','evidence-tab','feedback','source'].includes(String(r.action))))return bad()
    // A turn is private to its author. It cannot authorize an issue transition.
    const entry={id:m.id,workspace_id:workspace.id,user_id:user.id,location_id:loc?.id??null,
      message:{q:m.q,thread:m.thread,contextIssue:m.contextIssue,reply:m.reply,
        sentAt:Number.isSafeInteger(m.sentAt)&&m.sentAt>0&&m.sentAt<=Date.now()+60000?m.sentAt:Date.now()}}
    const saved=await admin.from('dashboard_chat_messages').upsert(entry,{onConflict:'id',ignoreDuplicates:true})
    if(saved.error?.code==='23514'&&saved.error.message==='This chat was deleted.')return json({error:saved.error.message},410)
    checked(saved)
    const persisted=checked(await admin.from('dashboard_chat_messages').select('id').eq('id',m.id).eq('workspace_id',workspace.id).eq('user_id',user.id).maybeSingle())
    return persisted?json({id:persisted.id}):stale()
  }
  if(action==='profile'&&text('name',80))return pref('profile',{name:text('name',80)})
  if(action==='brand-photo'&&/^data:image\/png;base64,[A-Za-z0-9+/=]{1,180000}$/.test(text('logo',180023)))return pref('logo',fields.logo)
  if(action==='business-profile'&&text('name',90)){
    checked(await admin.from('business_workspaces').update({name:text('name',90)}).eq('id',workspace.id).eq('account_id',account.id).eq('status','active').select('id').single())
    return json({saved:true})
  }
  if(action==='location'){
    const saved=checked(await admin.rpc('dashboard_add_location',{p_workspace:workspace.id,p_user:user.id,p_name:text('name',60),p_zone:text('timezone',100)||'UTC',p_limit:getPlanLimits(account.plan).locations,p_active:true}))
    return saved?json({id:saved}):bad('Check the location name and the number of locations included in your plan.')
  }
  if(action==='confirm-location'&&isUuid(fields.site)){
    const saved=checked(await admin.from('restaurants').update({workspace_id:workspace.id}).eq('id',fields.site)
      .eq('owner_email',account.owner_email).is('workspace_id',null).eq('active',true).select('id').maybeSingle())
    return saved?json(saved):stale()
  }
  if(action==='hourly-rate'&&num('rate',10000)!==null)return pref(action,num('rate',10000))
  if(action==='preferences')return pref(action,Object.fromEntries(['alerts','failures','updates'].map(k=>[k,fields[k]==='on'])))
  if(action==='privacy'&&['30 days','90 days','180 days'].includes(fields.retention))return pref(action,{retention:fields.retention,private:fields.private==='on'})
  if(action==='autonomy'&&['Review only','Assisted automation','Advanced automation'].includes(fields.level)&&num('limit',100000)!==null)return pref(action,{
    level:fields.level,limit:num('limit',100000),rules:Object.fromEntries(['message','task','reminder','quote','booking','schedule','policy'].map(k=>[k,k==='booking'||fields[k]==='on']))})
  if(action==='device'&&loc&&text('area',70)&&text('name',70)){
    const target=locations.find(l=>scope.labels[l.id]===fields.loc)
    if(!target)return bad()
    if(id){
      const ok=checked(await admin.rpc('tap_edit_device',{p_workspace:workspace.id,p_from:loc.id,p_location:target.id,p_device:id,p_name:text('name',70),p_placement:text('area',70)}))
      return ok?json({id}):stale()
    }
    if(!['Placard','Sticker'].includes(fields.type))return bad()
    const created=checked(await admin.rpc('tap_assign_device',{p_location:target.id,p_unit:null,p_name:text('name',70),p_product:fields.type==='Sticker'?'Dot':'Tap',p_spot:text('area',70),p_zone:target.pilot_timezone||'UTC'}))
    return json({id:created})
  }
  if(['device-state','confirm-archive'].includes(action)&&id&&loc){
    const active=fields.previous==='Active'
    if(!active&&(!['Inactive','Archived'].includes(fields.previous)||typeof fields.revokedAt!=='string'||!Number.isFinite(Date.parse(fields.revokedAt))))return bad()
    const stamp=Date.now()
    const revokedAt=active||action==='confirm-archive'?new Date(stamp).toISOString():null
    const query=admin.from('tap_placards').update({revoked_at:revokedAt}).eq('location_id',loc.id).eq('id',id)
    const result=checked(await (active?query.is('revoked_at',null):query.eq('revoked_at',fields.revokedAt)).select('id').maybeSingle())
    if(!result)return stale()
    if(action==='confirm-archive')return pref('archived-device:'+id,stamp)
    return json(result)
  }
  if(action==='flag'&&id&&loc){
    const row=checked(await admin.from('tap_feedback').select('id').eq('id',id).eq('location_id',loc.id).eq('is_test',false).maybeSingle())
    return row?pref('flag:'+id,fields.flag===true):stale()
  }
  if(action==='delivery'&&loc&&id){
    const confirmed=await deliverSlack(scope,loc.id,id).catch(()=>false)
    return confirmed?json({saved:true}):json({saved:false,warning:'Slack delivery could not be confirmed. Review the channel before checking again.'})
  }
  if(action==='calendar-delivery'&&loc&&id)return await deliverCalendar(scope,loc.id,id).catch(()=>false)?json({saved:true}):stale()
  if(action==='approve-calendar'&&loc&&id&&Number.isInteger(body.version)&&isUuid(fields.grant)){
    const selected=await calendarSelection(admin,workspace.id)
    if(!selected||selected.id!==fields.grant)return stale()
    const item=checked(await admin.from('dashboard_cases').select('context_dependencies,prepared_plan').eq('id',id)
      .eq('location_id',loc.id).eq('stage','plan').eq('version',body.version).maybeSingle())
    if(!item||item.prepared_plan)return stale()
    if((await inspectContext(scope,contextDependencies(item.context_dependencies))).some(record=>!record))return stale()
    try {
      const {starts,ends}=calendarTimes(text('starts',16),text('ends',16),selected.timezone)
      const result=await admin.rpc('context_calendar_approve',{w:workspace.id,actor:user.id,site:loc.id,issue:id,
        version:body.version,selected:selected.id,starts,ends})
      if(result.error?.message==='Connector source changed')return stale()
      if(result.error?.message==='Calendar draft requires an internal task')return bad('This instruction can be assigned as an internal task.')
      if(!checked(result))return stale()
      const confirmed=await deliverCalendar(scope,loc.id,id).catch(()=>false)
      return json({id,...(!confirmed&&{warning:'Instruction approved. Calendar delivery requires reconciliation.'})})
    }catch(error){if(error instanceof ConnectorError)return bad(error.message);throw error}
  }
  if(action==='associate'&&loc&&id&&Array.isArray(fields.issues)&&fields.issues.length<=500&&fields.issues.every(isUuid)){
    const feedback=checked(await admin.from('tap_feedback').select('id').eq('location_id',loc.id).eq('id',id).eq('is_test',false).maybeSingle())
    if(!feedback)return stale()
    const requested=[...new Set<string>(fields.issues)]
    if(requested.length){
      const [current,historical]=await Promise.all([
        admin.from('dashboard_cases').select('id').eq('location_id',loc.id).in('id',requested).then(checked),
        admin.from('issue_playbooks').select('id').eq('location_id',loc.id).eq('is_test',false).is('archived_at',null).in('id',requested).then(checked),
      ])
      if(new Set([...(current??[]),...(historical??[])].map(issue=>issue.id)).size!==requested.length)return stale()
    }
    return pref('associations:'+id,requested)
  }
  if(['prepare-plan','edit-prepared-plan'].includes(action)&&loc&&id&&Number.isInteger(body.version)){
    const version=body.version
    try {
      const generated=action==='prepare-plan' ? await buildIssuePlan(scope,loc.id,id,version,req.signal) : null
      let prepared=generated
      if(action==='edit-prepared-plan'){
        const row=checked(await admin.from('dashboard_cases').select('prepared_plan,context_dependencies')
          .eq('location_id',loc.id).eq('id',id).eq('version',version).eq('stage','plan').maybeSingle())
        if(!row?.prepared_plan)return stale()
        prepared={plan:reviseIssuePlan(row.prepared_plan,fields),refs:contextDependencies(row.context_dependencies),
          draft:text('draft',2000),timing:text('due',150)}
        if(!prepared.draft||!prepared.timing||!prepared.plan.followUp)return bad('Enter the instruction, timing and completion check.')
      }
      if(!prepared)return stale()
      if((await inspectContext(scope,prepared.refs)).some(record=>!record))return stale()
      if(prepared.plan.kind==='slack'&&(await planSlackDestination(scope,loc.id))?.grant!==prepared.plan.grant)return stale()
      const saved=await admin.rpc('dashboard_save_prepared_plan',{w:workspace.id,actor:user.id,site:loc.id,issue:id,
        revision:version,draft:prepared.draft,timing:prepared.timing,plan:prepared.plan,refs:prepared.refs})
      if(saved.error?.message==='Connector source changed')return stale()
      return checked(saved)?json({id:saved.data}):stale()
    }catch(error){
      const status=error instanceof Error&&'status' in error&&error.status===429?429:503
      return json({error:'The plan could not be prepared. Try again or write the instruction manually.'},status)
    }
  }
  if(action==='reject'&&loc&&id&&Number.isInteger(body.version)&&text('reason',1500)){
    const item=checked(await admin.from('dashboard_cases').select('activity,context_dependencies').eq('id',id).eq('location_id',loc.id)
      .eq('version',body.version).eq('stage','plan').maybeSingle())
    if(!item)return stale()
    const at=new Date().toISOString()
    const saved=checked(await admin.from('dashboard_cases').update({stage:'inspect',version:body.version+1,updated_at:at,prepared_plan:null,
      ...(item.context_dependencies.length ? { instruction:'', context_dependencies:[] } : {}),
      activity:[...item.activity,{at,action:'reject',who:'Owner',msg:'Requested a revision: '+text('reason',1500)}]})
      .eq('id',id).eq('location_id',loc.id).eq('version',body.version).eq('stage','plan').select('id').maybeSingle())
    return saved?json(saved):stale()
  }
  if(['investigate','plan','approve','approve-send','complete','verify'].includes(action)&&loc&&id){
    const version=Number.isInteger(body.version)?body.version:-1
    const unavailable=()=>json({error:'A selected source changed or was removed. Prepare a new instruction using current sources.'},409)
    if(action==='plan'&&Object.hasOwn(fields,'contextConsent')){
      const consent=text('contextConsent',60)
      if(!/^[A-Za-z0-9_-]{43}$/.test(consent))return bad()
      const digest=hashContext(consent)
      const grant=checked(await admin.from('context_consents').select('payload').eq('digest',digest)
        .eq('workspace_id',workspace.id).eq('actor',user.id).eq('purpose','case-draft').gt('expires_at',new Date().toISOString()).maybeSingle())
      if(!grant||grant.payload.issue!==id||grant.payload.version!==version)return stale()
      if((await inspectContext(scope,contextDependencies(grant.payload.refs))).some(r=>!r))return unavailable()
      const applied=await admin.rpc('context_apply_case_draft',{w:workspace.id,actor:user.id,site:loc.id,issue:id,
        version,consent:digest,draft:text('draft',2000),timing:text('due',150)})
      if(applied.error?.message==='Connector source changed')return unavailable()
      const saved=checked(applied)
      return saved?json({id:saved}):stale()
    }
    if(action==='approve'||action==='approve-send'){
      const row=checked(await admin.from('dashboard_cases').select('context_dependencies,prepared_plan').eq('location_id',loc.id)
        .eq('id',id).eq('version',version).maybeSingle())
      if(!row)return stale()
      if(row.prepared_plan?.homebaseSync && (await homebaseSaved(scope))?.syncedAt!==row.prepared_plan.homebaseSync)
        return bad('The Homebase schedule changed. Prepare the plan again before approving.')
      const refs=contextDependencies(row.context_dependencies)
      if(row.prepared_plan && (row.prepared_plan.kind==='slack')!==(action==='approve-send'))return stale()
      if(action==='approve-send'&&(!slackConfigured(workspace.id)||row.prepared_plan &&
        (row.prepared_plan.grant!==fields.grant||(await planSlackDestination(scope,loc.id))?.grant!==fields.grant)))return stale()
      if((await inspectContext(scope,refs)).some(r=>!r))return unavailable()
    }
    const changed=await admin.rpc('dashboard_case_action',{p_workspace:workspace.id,p_user:user.id,p_location:loc.id,p_id:id,p_action:action,
      p_version:version,p_text:text(action==='verify'?'observation':action==='approve-send'?'grant':'draft',2000),p_timing:text('due',150)})
    if(changed.error?.message==='Connector source changed')return unavailable()
    if(changed.error?.message==='Connector draft requires an internal task')return bad('This instruction can be assigned as an internal task.')
    if(changed.error?.message==='Prepared destination changed'||changed.error?.message==='Channel authorization changed'||changed.error?.message==='Calendar event is awaiting confirmation')return stale()
    const saved=checked(changed)
    if(saved&&action==='approve-send'&&!await deliverSlack(scope,loc.id,id))return json({saved:true,warning:'Instruction approved. Slack delivery requires reconciliation.'})
    return saved?json({id:saved}):stale()
  }
  if(['time-estimate','cost-comparison'].includes(action)&&id&&loc){
    const row=checked(await admin.from('dashboard_cases').select('id').eq('id',id).eq('location_id',loc.id).eq('stage','verified').maybeSingle())
    if(!row)return stale()
    if(action==='time-estimate'&&num('manual',100000)!==null&&num('assisted',100000)!==null&&text('basis',180))
      return pref(action+':'+id,{manual:num('manual',100000),assisted:num('assisted',100000),basis:text('basis',180)})
    if(action==='cost-comparison'&&num('before',99999999)!==null&&num('paid',99999999)!==null&&text('proof',240))
      return pref(action+':'+id,{before:num('before',99999999),paid:num('paid',99999999),proof:text('proof',240),owner:account.owner_email,at:Date.now()})
  }
  if(action==='checkout'&&isUuid(fields.request)){
    const catalog=await resolveDashboardCatalog()
    const keys=['tap','dot','bundle'] as const
    if(keys.some(k=>!Number.isInteger(fields[k])||fields[k]<0||fields[k]>99))return bad()
    const items=keys.filter(k=>fields[k]>0)
    if(!items.length||items.some(k=>!catalog[k]))return bad('The selected hardware is unavailable for checkout.')
    const address=fields.address
    if(!address||!['recipient','street','city','region','zip'].every(k=>typeof address[k]==='string'&&address[k].trim()&&address[k].length<=100)||
       !/^[A-Z]{2}$/.test(address.region)||!/^\d{5}(-\d{4})?$/.test(address.zip)||!['standard','express'].includes(fields.delivery))return bad()
    const customer=await purchaseCustomer(account,true)
    if(!customer)return bad('The billing customer could not be confirmed.')
    const stripe=getStripe()
    for await(const prior of stripe.checkout.sessions.list({customer,limit:100})){
      if(prior.metadata?.replova_order!=='hardware'||prior.metadata.workspace!==workspace.id||prior.metadata.account!==account.id||prior.metadata.request!==fields.request)continue
      if(prior.payment_status==='paid')return json({url:BASE_URL+'/dashboard/settings/hardware'})
      if(prior.status==='open'&&prior.url)return json({url:prior.url})
      return bad('The previous checkout closed. Review your basket before starting another order.')
    }
    const session=await stripe.checkout.sessions.create({customer,mode:'payment',
      line_items:items.map(k=>({price:catalog[k]!,quantity:fields[k]})),
      payment_intent_data:{shipping:{name:address.recipient,address:{line1:address.street,line2:String(address.unit||'').slice(0,60),city:address.city,state:address.region,postal_code:address.zip,country:'US'}}},
      shipping_options:[{shipping_rate_data:{type:'fixed_amount',fixed_amount:{currency:'usd',amount:fields.delivery==='standard'?500:1200},display_name:fields.delivery==='standard'?'Standard':'Express'}}],
      metadata:{replova_order:'hardware',account:account.id,workspace:workspace.id,request:fields.request,...Object.fromEntries(keys.map(k=>[k,String(fields[k])]))},
      success_url:BASE_URL+'/dashboard/settings/hardware',cancel_url:BASE_URL+'/dashboard/settings/hardware'
    },{idempotencyKey:'hardware:'+account.id+':'+fields.request})
    return json({url:session.url})
  }
  return bad('This operation is unavailable for this workspace.')
}
