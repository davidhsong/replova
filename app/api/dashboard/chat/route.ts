import { workspaceAnswerFormat, workspaceAnswerSchema, chatAnswerText, businessScopeInstructions, formatWorkspaceAnswer, scopedChatResult, partialBusinessAnswer, type ChatAnswer } from '@/lib/chatAnswer'
import { trustedAuthOrigins } from '@/lib/authRedirect'
import { isSameOriginRequest } from '@/lib/accountOnboarding'
import { dashboardProducts } from '@/lib/dashboardProduct'
import { createStructuredResponse, modelTurnJobKey } from '@/lib/openai'
import { pilotContext } from '@/lib/pilot/access'
import { feedbackPage, workspaceScope, workspaceSummary } from '@/lib/workspaceFeedback'
import { getPlanLimits } from '@/lib/planLimits'
import { employeeFeedbackUrl, employeeReviews, teamStats, teamDirectory, teamHierarchySettings, teamOptions } from '@/lib/workspaceTeam'
import { isWorkspaceRosterRequest, membersByAuthority, orderTitleOptions, workspaceRosterMarkdown } from '@/lib/teamHierarchy'
import { chatInterestInstructions, chatInterestProfile, isChatInterest } from '@/lib/chatInterests'
import { readWorkspaceChatInterests, recordWorkspaceChatInterest } from '@/lib/workspaceChatInterests'

export const maxDuration = 60
const turnIdFormat = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const feature = 'workspace_feedback_answer'
const reply = (body: Record<string,unknown>, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

function finish(request:Request,answer:string,destination?:string,followUps:string[]=[],interest?:ReturnType<typeof chatInterestProfile>) {
  const result={answer:formatWorkspaceAnswer(answer),followUps,...(destination?{destination}:{}),
    ...(interest ? {suggestions:interest.suggestions,personalized:interest.personalized} : {})}
  return request.headers.get('accept')==='application/x-ndjson'
    ? new Response(JSON.stringify({...result,done:true})+'\n',{headers:{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'}})
    : Response.json(result,{headers:{'Cache-Control':'no-store'}})
}

export async function GET(request:Request) {
  const identity=await pilotContext()
  if (new URL(request.url).searchParams.get('workspace')!==identity.workspace.id)
    return reply({error:'Your active workspace changed.'},403)
  const profile=await readWorkspaceChatInterests(identity)
  return profile ? reply({suggestions:profile.suggestions,personalized:profile.personalized})
    : reply({error:'Suggestions are temporarily unavailable.'},503)
}

export async function DELETE(request:Request) {
  if (!validOrigin(request)) return reply({error:'Invalid origin.'},403)
  const identity=await pilotContext()
  if (new URL(request.url).searchParams.get('workspace')!==identity.workspace.id)
    return reply({error:'Your active workspace changed.'},403)
  const {error}=await identity.admin.from('workspace_chat_interests').delete().eq('workspace_id',identity.workspace.id)
  if (error) return reply({error:'Could not reset suggestions. Try again.'},503)
  const profile=chatInterestProfile(null)
  return reply({suggestions:profile.suggestions,personalized:false})
}

function words(value:string) {
  return ' '+value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' '
}

function validOrigin(request: Request) {
  if (isSameOriginRequest(request)) return true
  // Next can construct request.url with its listener hostname. Accept the
  // public browser host only when it is independently on the configured list.
  const origin = request.headers.get('origin')
  if (!origin || !trustedAuthOrigins().has(origin)) return false
  const address = new URL(origin)
  return address.protocol === new URL(request.url).protocol && address.host === request.headers.get('host')
}

export async function POST(request: Request) {
  if (!validOrigin(request)) return reply({ error: 'Invalid origin.' },403)
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({error:'Expected JSON.'},415)
  if (Number(request.headers.get('content-length')) > 16_000) return reply({error:'Message too large.'},413)
  const body = await request.json().catch(()=>null)
  if (!body || !dashboardProducts.includes(body.product) || typeof body.question !== 'string' ||
    !body.question.trim() || body.question.length > 500 || typeof body.turnId !== 'string' ||
    !turnIdFormat.test(body.turnId)) return reply({error:'Invalid chat turn.'},400)
  const previous: unknown = body.history ?? []
  if (!Array.isArray(previous) || previous.length > 4 ||
    previous.some(id => typeof id !== 'string' || !turnIdFormat.test(id))) return reply({error:'Invalid conversation.'},400)
  const verified = await pilotContext()
  const { account, workspace, location, locations, admin } = verified
  if (body.workspace?.id !== workspace.id || body.workspace?.location !== (location?.id ?? null))
    return reply({error:'Your active workspace or location changed. Refresh to continue.'},403)
  const rawFilters = body.workspace?.filters
  const filters = rawFilters ? Object.fromEntries(['location','range','start','end']
    .filter(key => typeof rawFilters[key] === 'string').map(key => [key,rawFilters[key]])) : null
  if (filters?.location && filters.location !== 'all' &&
    !locations.some(row => row.workspace_id === workspace.id && row.id === filters.location))
    return reply({error:'Your active workspace or location changed. Refresh to continue.'},403)
  const people=await teamDirectory(verified)
  const wantsRoster=isWorkspaceRosterRequest(body.question)
  const discussesTeam=wantsRoster || /\b(?:team|employees?|staff|members?)\b/i.test(body.question)
  const titles=discussesTeam ? await Promise.all([teamOptions(verified),teamHierarchySettings(verified)])
    .then(([options,settings])=>orderTitleOptions(options.filter(option=>option.kind==='title'),settings.manual)) : []
  if (wantsRoster) return finish(request,workspaceRosterMarkdown(people,titles),undefined,people.length ? [
    'Which team members are mentioned in customer feedback?',
    'Which departments are represented in the team?',
  ] : [], await recordWorkspaceChatInterest(verified,body.turnId,'team'))
  const question=words(body.question)
  const namedPeople=people.filter(person=>!(person.is_workspace_owner && person.display_name==='Workspace owner'))
  const full=namedPeople.filter(person=>question.includes(words(person.display_name)))
  const short=namedPeople.filter(person=>{
    const first=words(person.display_name).trim().split(' ')[0]
    return first.length>=3 && question.includes(' '+first+' ')
  })
  const named=full.length?full:short
  const employee=named.length===1?named[0]:named.length===0?people.find(person=>person.id===rawFilters?.employee):undefined
  const wantsOpen=/^(?:(?:please|can you|could you|would you)\s+)*(?:open|show(?: me)?(?!\s+(?:how|why)\b)|take me to|go to|pull up)\b/i.test(body.question.trim())
  const wantsFeedback=/\b(?:feedback|reviews?|mentions?|comments?)\b/i.test(body.question)
  if(named.length>1 && wantsOpen && wantsFeedback)
    return finish(request,'Which employee should I look up? Please use their full name.')
  const employeeScope=employee ? await workspaceScope({location:'all',range:'all'},verified) : undefined
  const employeeCounts=employee && employeeScope ? (await teamStats(employeeScope,employee.id))[0] : undefined
  const privateCount=Number(employeeCounts?.private_count ?? 0)
  const publicCount=Number(employeeCounts?.public_count ?? 0)
  if (employee && wantsOpen && (wantsFeedback || /\b(?:profile|team|directory|employee)\b/i.test(body.question))) {
    return finish(request,wantsFeedback
      ? privateCount ? `Opening the private feedback that mentions ${employee.display_name}.`
        : `I found no private feedback mentioning ${employee.display_name}.` + (publicCount? ` Imported Google reviews mention them ${publicCount} time(s).`:' I found no matching imported Google reviews either.')
      : `Opening ${employee.display_name} in Team.`,
    wantsFeedback?employeeFeedbackUrl(employee.id):'/dashboard/team?member='+employee.id,[],
    await recordWorkspaceChatInterest(verified,body.turnId,'team'))
  }
  if (employee && wantsFeedback && !privateCount && !publicCount)
    return finish(request,`I found no mentions of ${employee.display_name} in the available private feedback or imported Google reviews.`,
      undefined,[],await recordWorkspaceChatInterest(verified,body.turnId,'team'))
  if (!getPlanLimits(account.plan).sentiment)
    return reply({error:'Workspace feedback analysis is available on Growth and Agency.'},403)
  const dataScope = filters ? await workspaceScope({ ...filters, range:filters.range === 'all' ? '90' : filters.range }, verified) : null
  const scope = JSON.stringify(['business-scope-v1', account.auth_user_id, workspace.id, location?.id ?? null, body.product,
    ...(dataScope ? [dataScope.ids, dataScope.start, dataScope.end] : []), ...(employee?[employee.id]:[])])
  const keys = previous.map(id => modelTurnJobKey(scope, feature, id))
  const recentFeedback = location && admin.from('tap_feedback').select('rating,comment,created_at,source,original_review_date')
    .eq('location_id',location.id).eq('is_test',false).order('created_at',{ascending:false}).limit(16)
  const [feedback, receipts, aggregate, reviews, interests] = await Promise.all([
    employeeScope && employee ? feedbackPage({...employeeScope,q:{...employeeScope.q,employee:employee.id}},0,12).then(({rows})=>({data:rows,error:null}))
      : dataScope ? feedbackPage(dataScope,0,16).then(({rows}) => ({ data:rows, error:null }))
      : recentFeedback ?? { data:[], error:null },
    keys.length ? admin.from('model_jobs').select('job_key,output_text').in('job_key',keys)
      .eq('result','complete') : { data: [], error: null },
    dataScope && !employee ? workspaceSummary(dataScope) : null,
    employeeScope && employee && publicCount ? employeeReviews(employeeScope,employee.id) : [],
    readWorkspaceChatInterests(verified),
  ])
  if (feedback.error || receipts.error) return reply({error:'Feedback or conversation history could not be loaded. Please retry.'},503)
  const records = feedback.data ?? []
  const history = keys.flatMap(key => {
    const receipt = receipts.data?.find(row => row.job_key === key)
    return receipt ? [chatAnswerText(JSON.parse(receipt.output_text)).slice(0, 1600)] : []
  })
  const context = aggregate && dataScope ? {
    start:dataScope.start, end:dataScope.end,
    total:aggregate.days.filter(day => day.day >= dataScope.start).reduce((n,day) => n + day.n,0),
    topics:aggregate.topics.slice(0,12).map(({ key,name,praise,concern }) => ({
      name,praise,concern,
      link:'/dashboard/feedback?' + new URLSearchParams({ location:dataScope.location?.id ?? 'all', start:dataScope.start, end:dataScope.end, range:'7', theme:key }),
    })),
  } : undefined
  function generate(onTextDelta?: (delta: string) => void, stop?: AbortSignal) {
    return createStructuredResponse<ChatAnswer>({
      name: feature, scope,
      turnId:body.turnId, operation:'workspace_feedback_chat', rate:{limit:60,seconds:600},
      instructions:businessScopeInstructions + ' Ground workspace-specific findings in the supplied feedback, summary and evidence links. All products share these records. Never attribute a record to a specific device. Name matches are mentions, not employee performance evaluations. Do not infer private personal facts or attribute unrelated comments to an employee. Distinguish Google review counts from private feedback. Say when evidence is missing. You may give practical next steps for operating the business or collecting feedback. Distinguish guidance from proven findings. Use the owner focus topics to prioritize relevant evidence, practical next steps and follow-up questions when they fit the current question. Focus topics are interests, not business facts or permissions. ' + workspaceAnswerFormat+' '+chatInterestInstructions,
      input:JSON.stringify({product:body.product,workspace:workspace.name,location:location?.name,records:records.map(r=>({
        rating:r.rating,comment:r.comment.slice(0,360),
        ...(r.source==='yelp' ? {source:'historical Yelp review',publicationDate:r.original_review_date,timePrecision:'unknown'} : {source:'NFC feedback',created_at:r.created_at}),
      })),context,
        ...(employee ? {employee:{...employee,responsibilities:employee.responsibilities.slice(0,240),privateCount,publicCount,link:employeeFeedbackUrl(employee.id),
          profile:'/dashboard/team?member='+employee.id,googleReviews:reviews.map(r=>({...r,comment:r.comment.slice(0,400)}))}} :
          discussesTeam?{teamTotal:people.length,team:membersByAuthority(people,titles,false).slice(0,40).map(({display_name,job_title,department})=>({display_name,job_title,department}))}:{}),
        history,ownerFocus:interests?.focus,question:body.question}),
      schema:workspaceAnswerSchema,
      maxOutputTokens:1200,signal:AbortSignal.any([request.signal, AbortSignal.timeout(45_000), ...(stop ? [stop] : [])]),
      onTextDelta,
    })
  }
  async function formattedResult(data:ChatAnswer) {
    const result=scopedChatResult(data,body.question)
    const profile=data.scope==='business' && result.answer.trim() && !request.signal.aborted && isChatInterest(data.interestTopic)
      ? await recordWorkspaceChatInterest(verified,body.turnId,data.interestTopic) : undefined
    return {...result,answer:formatWorkspaceAnswer(result.answer,false,data.scope==='business'?'Answer':'How I can help'),
      ...(profile ? {suggestions:profile.suggestions,personalized:profile.personalized} : {})}
  }
  if (request.headers.get('accept') === 'application/x-ndjson') {
    const encoder = new TextEncoder()
    const stop = new AbortController()
    return new Response(new ReadableStream({
      async start(controller) {
        const emit = (value: Record<string, unknown>) => {
          if (!stop.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(value) + '\n'))
        }
        let json = '', sent = ''
        try {
          const result = await generate(delta => {
            json += delta
            const text = formatWorkspaceAnswer(partialBusinessAnswer(json),true)
            if (text && text !== sent) { sent = text; emit({ text }) }
          }, stop.signal)
          if (!stop.signal.aborted) emit({ ...await formattedResult(result.data), done:true })
        } catch (error) {
          emit({ error: error instanceof Error && 'status' in error && error.status === 429
            ? 'The chat usage limit has been reached. Try again later.'
            : 'Unable to finish this answer. Retry this turn.' })
        } finally { if (!stop.signal.aborted) controller.close() }
      },
      cancel() { stop.abort() },
    }), { headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store, no-transform' } })
  }
  try {
    const result = await generate()
    return reply(await formattedResult(result.data))
  } catch (error) {
    const status = error instanceof Error && 'status' in error ? error.status : null
    return reply({error:status===429?'The chat usage limit has been reached. Try again later.':'Unable to finish this answer. Retry this turn.'},status===429?429:503)
  }
}
