import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { dashboardDocument } from '../../lib/dashboardDocument'
import { conversationFixtures, harborleafAnswer } from '../fixtures/askReplova.mjs'

const previewQuestion = 'How can I improve shift handoffs?'
const previewAnswer = {
  heading: 'Improving shift handoffs',
  body: 'Use a short checklist for every shift handoff. Record open items, name the next owner, and ask the incoming lead to confirm receipt before the outgoing shift leaves.',
  historyTitle: 'Shift handoff checklist',
}

const git=(...args:string[])=>execFileSync('git',args,{encoding:'utf8'}).trim()
const commit=git('rev-parse','HEAD')
const branch=git('branch','--show-current')
git('merge-base','--is-ancestor','084f71c',commit)
const port=Number(process.env.REPLOVA_ASK_PREVIEW_PORT||4768)
assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535)
const origin='http://127.0.0.1:'+port
const workspace='harborleaf-local'
const location='All locations'
const linksFile=process.env.REPLOVA_ASK_PREVIEW_SOURCES
const saved=linksFile?JSON.parse(await readFile(linksFile,'utf8')):null
const harborleaf={...harborleafAnswer,...saved}
const citedPaths=new Set<string>((saved?.citations??[]).flatMap((cite:{href?:string})=>
  cite.href?.startsWith('/api/dashboard/connections/context?')?[cite.href]:[]))
const chat=[conversationFixtures[2],conversationFixtures[1],conversationFixtures[0]].flatMap((fixture,index)=>
  fixture.turns.map((message,turn)=>({
    id:'fixture-'+index+'-'+turn,thread:'fixture-'+index,location,q:message.q,
    reply:fixture===conversationFixtures[0]?harborleaf:message.reply,
  })))
const cons=Object.fromEntries(['Slack','Homebase','Google Drive','Gmail','Google Calendar','Microsoft Teams','Outlook','Discord','iMessage']
  .map(name=>[name,{status:name==='Google Drive'?'Connected':'Unavailable',sources:[],configured:name==='Google Drive'}]))
type Turn=typeof chat[number]
type PreviewSession={chat:Turn[];thread:string}
const sessions=new Map<string,PreviewSession>()
const cookie='replova_ask_preview'

function previewSession(req:IncomingMessage,res:ServerResponse) {
  const id=req.headers.cookie?.match(/(?:^|;\s*)replova_ask_preview=([\w-]+)/)?.[1]
  const active=id&&sessions.get(id)
  if(active)return active
  const next=randomUUID()
  const session={chat:structuredClone(chat),thread:'original'}
  sessions.set(next,session)
  res.setHeader('Set-Cookie',cookie+'='+next+'; Path=/; HttpOnly; SameSite=Lax')
  return session
}

function workspaceModel(session:PreviewSession,openChat=false) {
  return {
    route:'Feedback',openChat,location,theme:'dark',workspace,locations:[],
    state:{
      name:'Replova Staging Acceptance',profile:{name:'Workspace owner',logos:[]},clock:Date.now(),locs:[],
      notices:[],issues:[],devices:[],feedback:[],commerce:{status:'active'},cons,chat:session.chat,
      chatViews:[{location,thread:session.thread,issue:''}],
    },
  }
}

function json(res:ServerResponse,status:number,value:unknown,action:string) {
  res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(value))
  console.log(action,status)
}
async function body(req:IncomingMessage) {
  let raw=''
  for await(const chunk of req){
    raw+=chunk
    if(raw.length>65536)throw new Error('Fixture request too large')
  }
  return JSON.parse(raw)
}

const server=createServer(async(req,res)=>{
  const url=new URL(req.url||'/',origin)
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Replova-Fixture-Commit',commit)
  if(req.method==='GET'&&url.pathname==='/_fixture/status')
    return json(res,200,{commit,branch,fixture:'Harborleaf',question:previewQuestion},'status')
  if(req.method==='GET'&&url.pathname==='/dashboard/feedback'){
    const showHistory=url.searchParams.get('history')==='1'
    const rendered=await dashboardDocument(workspaceModel(previewSession(req,res),showHistory))
    // Old preview bookmarks may request the dialog once. Later refreshes use the clean address.
    const html=showHistory?rendered.replace('</body>',"<script>const cleanPreviewUrl=new URL(location.href);cleanPreviewUrl.searchParams.delete('history');history.replaceState(history.state,'',cleanPreviewUrl);modal('chat-history')</script></body>"):rendered
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html)
    console.log('feedback',200)
    return
  }
  if(req.method==='GET'&&citedPaths.has(url.pathname+url.search)){
    res.writeHead(303,{Location:'https://replova-netlify-staging.netlify.app'+url.pathname+url.search,'Referrer-Policy':'no-referrer'}).end()
    return
  }
  if(url.pathname!=='/api/dashboard/workspace')return json(res,404,{error:'Fixture route unavailable.'},'route')
  if(req.method==='GET'&&url.searchParams.has('session')){
    return url.searchParams.get('session')===workspace
      ?json(res,200,{authenticated:true},'session')
      :json(res,409,{error:'Workspace changed.'},'session')
  }
  const session=previewSession(req,res)
  if(req.method==='GET'&&url.searchParams.get('workspace')===workspace)
    return json(res,200,workspaceModel(session),'workspace')
  if(req.method!=='POST')return json(res,404,{error:'Fixture route unavailable.'},'workspace')
  try{
    const request=await body(req)
    const {action,fields}=request
    if(request.workspace!==workspace)return json(res,409,{error:'Workspace changed.'},'workspace')
    if(action==='chat-view'&&typeof fields?.thread==='string'){
      session.thread=fields.thread
      return json(res,200,{saved:true},action)
    }
    if(action==='question'&&typeof fields?.q==='string'&&fields.q.trim()){
      const reply=/\b(?:shift |team )?hand[ -]?offs?\b/i.test(fields.q)?previewAnswer:{
        heading:'Local preview answer',
        body:'This preview uses sample replies. For a complete example, ask how to improve shift handoffs.',
      }
      return json(res,200,{answer:{...reply,at:Date.now(),trace:{scope:location,
        steps:[{command:'fixture.answer',result:'Loaded a simulated answer'}],evidence:[]}}},action)
    }
    if(action==='chat'&&typeof fields?.message?.id==='string'&&typeof fields.message.q==='string'&&typeof fields.message.reply?.body==='string'){
      const message=fields.message
      if(!session.chat.some(turn=>turn.id===message.id))session.chat.push({...message,location})
      return json(res,200,{id:message.id},action)
    }
    return json(res,400,{error:'This action is unavailable in the local preview.'},'workspace')
  }catch{
    return json(res,400,{error:'The local preview request was invalid.'},'workspace')
  }
})
server.listen(port,'127.0.0.1',()=>console.log(JSON.stringify({url:origin+'/dashboard/feedback',branch,commit})))
