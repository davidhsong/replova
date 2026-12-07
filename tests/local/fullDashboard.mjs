import { createCipheriv, createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { localSlackAdapter, localSlackEnvironment, seedPreparedPlanFixtures, simulatePreparedPlan } from './preparedPlanFixtures.mjs'
import { harborleafQuestion, harborleafAnswer } from '../fixtures/askReplova.mjs'

const root = process.cwd()
const tools = process.env.PILOT_LOCAL_TOOLS || path.join(tmpdir(), 'replova-pilot-local')
const data = path.resolve(process.env.REPLOVA_OWNER_DATA || path.join(process.env.LOCALAPPDATA || tmpdir(), 'Replova', 'owner-dashboard'))
const origin = 'http://localhost:4778'
const api = 'http://127.0.0.1:4779'
const rest = 'http://127.0.0.1:4780'
const configPath = path.join(data, 'local.json')
const email = 'owner@example.invalid'
const password = 'ReplovaLocalOwner!47'
const id = 'e56930ca-6f97-4e49-93f3-74120552a603'
const subject = 'local-harborleaf'
const docs = [
  {id:'harborleaf_local_policy', title:'Harborleaf Service Policy', body:'Harborleaf service review policy: three independent reports of the same issue in 45 minutes trigger a review. Use KITE-4827. The review must be acknowledged within 12 minutes.'},
  {id:'harborleaf_local_handoff', title:'Harborleaf West Store Handoff', body:'Harborleaf West Store handoff: Mira Vale is the acting shift lead and records the review in the Indigo Shift Ledger. Jules Reed reviews proposed corrective action.'},
]

if (process.argv.includes('--stop')) {
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  const response = await fetch(api + '/stop', {method:'POST', headers:{authorization:'Bearer ' + config.secret}})
  if (!response.ok) throw Error('Local owner service rejected stop.')
  for (let attempt=0;attempt<60;attempt++) {
    try { await fetch(api+'/health'); await sleep(250) } catch { break }
  }
  process.exit(0)
}

mkdirSync(data, {recursive:true})
if (!existsSync(configPath)) writeFileSync(configPath, JSON.stringify({
  secret:randomBytes(40).toString('hex'), dbPassword:randomBytes(24).toString('hex'), driveKey:randomBytes(32).toString('base64'),
}))
const config = JSON.parse(readFileSync(configPath, 'utf8'))
const slackKey = createHmac('sha256',config.secret).update('local-slack-key').digest('base64')
const slack = localSlackAdapter(data)
const { default: Embedded } = await import(pathToFileURL(path.join(tools,'node_modules/embedded-postgres/dist/index.js')))
const pg = new Embedded({ databaseDir:path.join(data,'db'), port:4781, user:'postgres', password:config.dbPassword,
  initdbFlags:['--encoding=UTF8','--locale=C'], postgresFlags:['-c','io_method=sync','-c','listen_addresses=127.0.0.1'],
  persistent:true, onLog:()=>{}, onError:console.error, autoRehydrateSymlinks:true })

function jwt(role, sub) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const unsigned = encode({alg:'HS256',typ:'JWT'}) + '.' + encode({role,sub,email:sub ? email : undefined,exp:Math.floor(Date.now()/1000)+86400*180})
  return unsigned + '.' + createHmac('sha256',config.secret).update(unsigned).digest('base64url')
}
const anon=jwt('anon'), service=jwt('service_role')
const actor={id,email,aud:'authenticated',role:'authenticated',created_at:'2026-01-01T00:00:00Z',email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{provider:'email',providers:['email']},user_metadata:{}}
const refresh = createHmac('sha256',config.secret).update('local-refresh').digest('hex')
const login = () => ({access_token:jwt('authenticated',id),refresh_token:refresh,expires_in:86400*180,token_type:'bearer',user:actor})
const validUser = req => {
  const value = req.headers.authorization?.slice(7) || ''
  const [header,payload,signature] = value.split('.')
  if (!signature || signature !== createHmac('sha256',config.secret).update(header+'.'+payload).digest('base64url')) return false
  const claims = JSON.parse(Buffer.from(payload,'base64url'))
  return claims.role==='authenticated' && claims.sub===id && claims.exp>Date.now()/1000
}
const json = (res,status,value) => res.writeHead(status,{'content-type':'application/json'}).end(JSON.stringify(value))
async function read(req) {
  const parts=[]
  for await (const chunk of req) parts.push(chunk)
  return Buffer.concat(parts)
}

async function seed(client) {
  const {rows:[{present}]} = await client.query("select to_regclass('public.dashboard_chat_messages') is not null as present")
  if (present && (await client.query('select id from auth.users where id=$1',[id])).rowCount) return
  if (!present) {
    await client.query(readFileSync('tests/sql/localSupabase.sql','utf8'))
    for (const file of readdirSync('supabase/migrations').filter(name=>name.endsWith('.sql')).sort()) {
      try { await client.query(readFileSync('supabase/migrations/'+file,'utf8').replace(/CREATE EXTENSION IF NOT EXISTS pgcrypto\s*;/gi,'')) }
      catch (error) { throw Error(file+': '+error.message,{cause:error}) }
    }
  }
  await client.query('begin')
  try {
    await client.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id,email])
    await client.query("select * from provision_replova_account_workspace_internal($1,$2,'Harborleaf Local Testing','growth')",[id,email])
    await client.query('update accounts set terms_accepted_at=now() where owner_email=$1',[email])
    const {rows:[{workspace}]}=await client.query('select w.id as workspace from business_workspaces w join accounts a on a.id=w.account_id where a.owner_email=$1',[email])
    const {rows:[{location}]}=await client.query("select dashboard_add_location($1,$2,'Harborleaf West Store','America/Los_Angeles',5,true) as location",[workspace,id])
    const {rows:[{id:placard}]}=await client.query("insert into tap_placards(location_id,placement) values($1,'West Store pickup counter') returning id",[location])
    for (const [rating,comment] of [
      [2,'Pickup counter rehearsal: I waited 20 minutes and nobody gave me an update.'],
      [2,'Pickup counter practice: my order was ready but I was not called.'],
      [5,'The west entrance signs were easy to follow.'],
    ]) await client.query("insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status) values(gen_random_uuid(),$1,$2,$3,$4,false,'ready')",[location,placard,rating,comment])
    const iv=randomBytes(12)
    const cipher=createCipheriv('aes-256-gcm',Buffer.from(config.driveKey,'base64'),iv)
    cipher.setAAD(Buffer.from(JSON.stringify([workspace,subject])))
    const credential=Buffer.concat([iv,cipher.update('fixture-refresh'),cipher.final(),cipher.getAuthTag()]).toString('base64')
    const {rows:[{id:connection}]}=await client.query('insert into context_drive_connections(workspace_id,google_subject,email,credential) values($1,$2,$3,$4) returning id',[workspace,subject,email,credential])
    const citations=[]
    for (const doc of docs) {
      const digest=createHash('sha256').update(doc.body).digest('hex')
      const {rows:[{id:source}]}=await client.query(`insert into context_sources(workspace_id,provider,connection_id,account_subject,external_id,title,revision,digest,body,status,synced_at)
        values($1,'drive',$2,$3,$4,$5,'1',$6,$7,'ready',now()) returning id`,[workspace,connection,subject,doc.id,doc.title,digest,doc.body])
      citations.push({label:doc.title,href:'/api/dashboard/connections/context?'+new URLSearchParams({workspace,source,revision:digest})})
    }
    const chatId=randomUUID()
    const turn={id:chatId,thread:randomUUID(),location:'All locations',q:harborleafQuestion,reply:{...harborleafAnswer,citations}}
    await client.query('insert into dashboard_chat_messages(id,workspace_id,user_id,message) values($1,$2,$3,$4)',[chatId,workspace,id,turn])
    await client.query('commit')
  } catch (error) { await client.query('rollback'); throw error }
}

function simulatedModel(request) {
  const input=JSON.parse(request.input)
  if (request.text?.format?.name==='dashboard_issue_plan') return simulatePreparedPlan(input)
  const schema=request.text?.format?.schema?.properties || {}
  if (schema.findings && schema.historyTitle) {
    const question=input.question || ''
    const findings=input.sources.filter(source=>docs.some(doc=>doc.title===source.label)).map(source=>({source:source.index,text:source.text}))
    if (/harborleaf|KITE-4827|mira vale/i.test(question) && findings.length) return {
      heading:'Harborleaf service review',historyTitle:'Harborleaf service review routing',draft:null,findings,
      body:'Simulated local answer. Use routing code KITE-4827 for the service review. Mira Vale records it in the Indigo Shift Ledger; Jules Reed reviews the proposed corrective action.',
    }
    if (!/pickup|handoff|wait|queue/i.test(question)) return {
      heading:'Local demo answer', historyTitle:'', draft:null, findings:[],
      body:'Simulated local answer. This test model has samples for Harborleaf service reviews and pickup counter handoffs. Try asking which code Harborleaf uses when a service review is triggered.',
    }
    return {heading:'Pickup counter handoffs',historyTitle:'Pickup counter handoffs',draft:null,
      body:'Simulated local answer. Record who owns each pickup, give the customer an updated estimate, and confirm the handoff with the next shift.',
      findings:input.sources.filter(source=>/Pickup counter/.test(source.text)).slice(0,2).map(source=>({source:source.index,text:source.text}))}
  }
  if (request.text?.format?.name==='local_feedback') return {sentiment:'negative',urgent:false,summary:'Simulated feedback analysis: pickup waits.',themes:[]}
  return null
}

let sidecar, client, next, postgrest, databaseStarted=false, shuttingDown=false
const kill=child=> {
  if (!child?.pid || child.exitCode!==null) return
  if (process.platform==='win32') spawnSync('taskkill',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'})
  else child.kill()
}
async function stop() {
  if (shuttingDown) return
  shuttingDown=true
  kill(next); kill(postgrest)
  await client?.end()
  if (databaseStarted) await pg.stop()
  sidecar?.closeAllConnections()
  sidecar?.close()
}

try {
  sidecar=createServer(async (req,res)=>{
    try {
      const url=new URL(req.url,api)
      if (url.pathname==='/health') return json(res,200,{mode:'local owner fixture'})
      if (url.pathname==='/stop' && req.method==='POST' && req.headers.authorization==='Bearer '+config.secret) {
        json(res,200,{stopping:true}); void stop().catch(console.error); return
      }
      if (url.pathname==='/auth/v1/token' && req.method==='POST') {
        const credentials=JSON.parse(await read(req))
        if ((url.searchParams.get('grant_type')==='password' && credentials.email===email && credentials.password===password) ||
            (url.searchParams.get('grant_type')==='refresh_token' && credentials.refresh_token===refresh)) return json(res,200,login())
        return json(res,400,{code:'invalid_credentials',message:'Invalid local owner credentials'})
      }
      if (url.pathname==='/auth/v1/user') return validUser(req) ? json(res,200,actor) : json(res,401,{message:'Invalid local session'})
      if (url.pathname==='/auth/v1/logout') return res.writeHead(204).end()
      if (url.pathname==='/v1/responses' && req.method==='POST') {
        const model=JSON.parse(await read(req))
        const result=simulatedModel(model)
        console.log('Simulated model:',model.text?.format?.name)
        if (!result) return json(res,400,{error:{message:'This model operation has no local fixture.'}})
        return json(res,200,{id:'resp_'+randomUUID(),object:'response',status:'completed',model:model.model,
          output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(result)}]}],usage:{input_tokens:1,output_tokens:1}})
      }
      if (url.pathname.startsWith('/slack/api/')) return await slack(req,res,url,read,json)
      if (url.pathname==='/google/oauth2.googleapis.com/token') return json(res,200,{access_token:'local-fixture',expires_in:3600})
      if (url.pathname.startsWith('/google/www.googleapis.com/drive/v3/files/')) {
        const file=url.pathname.split('/')[6]
        const doc=docs.find(item=>item.id===file)
        if (!doc) return json(res,404,{error:'Unknown simulated document'})
        if (url.pathname.endsWith('/export')) return res.end(doc.body)
        return json(res,200,{id:doc.id,name:doc.title,mimeType:'application/vnd.google-apps.document',version:'1',isAppAuthorized:true})
      }
      if (!url.pathname.startsWith('/rest/v1/')) return json(res,404,{message:'No local adapter for this service'})
      const headers={...req.headers}
      for (const name of ['host','content-length','connection']) delete headers[name]
      const upstream=await fetch(rest+req.url.slice(8),{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:await read(req)})
      res.writeHead(upstream.status,Object.fromEntries([...upstream.headers].filter(([name])=>!['connection','content-length','content-encoding','transfer-encoding'].includes(name))))
      res.end(Buffer.from(await upstream.arrayBuffer()))
    } catch (error) { console.error('Local adapter:',error.message); if (!res.headersSent) json(res,502,{message:'Local adapter error'}); else res.end() }
  })
  await new Promise((resolve,reject)=>sidecar.once('error',reject).listen(4779,'127.0.0.1',resolve))
  if (!existsSync(path.join(data,'db','PG_VERSION'))) await pg.initialise()
  await pg.start(); databaseStarted=true
  client=pg.getPgClient(); await client.connect(); await seed(client)
  await seedPreparedPlanFixtures(client,id,email,slackKey)
  const postgrestBin=process.env.POSTGREST_BIN || path.join(tools,'bin',process.platform==='win32'?'postgrest.exe':'postgrest')
  postgrest=spawn(postgrestBin,[],{windowsHide:true,stdio:'inherit',env:{...process.env,
    PATH:process.platform==='win32'?path.join(tools,'node_modules/@embedded-postgres/windows-x64/native/bin')+';'+process.env.PATH:process.env.PATH,
    PGRST_DB_URI:'postgres://postgres:'+config.dbPassword+'@127.0.0.1:4781/postgres',PGRST_DB_SCHEMAS:'public',PGRST_DB_ANON_ROLE:'anon',
    PGRST_JWT_SECRET:config.secret,PGRST_SERVER_PORT:'4780',PGRST_SERVER_HOST:'127.0.0.1'}})
  const guard=path.join(data,'loopback.cjs')
  writeFileSync(guard,`const net=require('node:net'); const connect=net.Socket.prototype.connect; const actualFetch=globalThis.fetch;
    const loopback=host=>!host||['127.0.0.1','::1','localhost'].includes(host);
    net.Socket.prototype.connect=function(...args){const opts=Array.isArray(args[0])?args[0][0]:net._normalizeArgs(args)[0]; if(!loopback(opts.host)) throw Error('Local owner harness blocks external connections'); return connect.apply(this,args)};
    globalThis.fetch=function(input,init){const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);
      if(['oauth2.googleapis.com','www.googleapis.com'].includes(url.hostname)) return actualFetch('${api}/google/'+url.hostname+url.pathname+url.search,init);
      if(url.origin==='https://slack.com'&&url.pathname.startsWith('/api/')) return actualFetch('${api}/slack'+url.pathname+url.search,init);
      if(!loopback(url.hostname)) return Promise.reject(Error('Local owner harness blocks external requests')); return actualFetch(input,init)};`)
  if (readdirSync(root).some(name=>/^\.env(?:\.|$)/.test(name) && name!=='.env.example')) throw Error('Remove environment files from the dedicated local owner worktree before launching.')
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([name])=>/^(Path|SystemRoot|SystemDrive|ComSpec|PATHEXT|TEMP|TMP|USERPROFILE|LOCALAPPDATA|APPDATA|WINDIR|HOME|NUMBER_OF_PROCESSORS)$/i.test(name))),
    NEXT_PUBLIC_SUPABASE_URL:api,NEXT_PUBLIC_SUPABASE_ANON_KEY:anon,SUPABASE_SERVICE_ROLE_KEY:service,
    NEXT_PUBLIC_BASE_URL:origin,NEXT_PUBLIC_APP_URL:origin,NEXT_PUBLIC_MARKETING_URL:origin,
    DEVICE_PUBLIC_ORIGIN:origin,CRON_SECRET:config.secret, OPENAI_API_KEY:'local-fixture',OPENAI_BASE_URL:api+'/v1',
    CONTEXT_DRIVE_CLIENT_ID:'local-simulated-drive',CONTEXT_DRIVE_CLIENT_SECRET:'local-fixture-only',CONTEXT_DRIVE_ENCRYPTION_KEY:config.driveKey,
    ...localSlackEnvironment(slackKey),
    NEXT_TELEMETRY_DISABLED:'1',NODE_OPTIONS:'--require "'+guard.split(path.sep).join('/')+'"' }
  next=spawn(process.execPath,[path.join(root,'node_modules/next/dist/bin/next'),'dev','--webpack','--hostname','127.0.0.1','--port','4778'],{cwd:root,windowsHide:true,stdio:'inherit',env})
  for (const child of [next,postgrest]) {
    child.once('error',error=>{if(!shuttingDown){console.error(error);process.exitCode=1;void stop()}})
    child.once('exit',code=>{if(!shuttingDown){console.error('Local service exited:',code);process.exitCode=1;void stop()}})
  }
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>void stop())
  const version=execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim()
  console.log('Persistent local owner workspace:',origin+'/dashboard',version,data)
} catch (error) {
  console.error(error); process.exitCode=1; await stop()
}
