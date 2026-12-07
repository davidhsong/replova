import { createServer } from 'node:http'
import { rm } from 'node:fs/promises'
import { createServer as createSocketServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { profileNavigation } from './navigationProfile.mjs'
import { checkPublicNavigation } from './publicNavigation.mjs'
import { checkDemoBooking } from './websiteAuditBooking.mjs'
import { rehearse } from './pilotBrowser.mjs'
import { verifyUsage } from './usage.mjs'
import { rehearseFlow } from './feedbackFlow.mjs'
import { evidenceRehearsal } from './tapEvidence.mjs'
import { benchmark } from './pilotVolume.mjs'
import { sentimentReplay } from './pilotSentimentReplay.mjs'
import { commentSentimentCheck } from './pilotCommentSentiment.mjs'
import { scopedAnalysis } from './pilotScope.mjs'
import { createHmac, randomUUID, randomBytes } from 'node:crypto'
import {
  readFileSync,
  readdirSync,
  mkdtempSync,
  cpSync,
  symlinkSync,
  openSync,
  writeFileSync,
  closeSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'
const root = process.cwd(),
  tools = process.env.PILOT_LOCAL_TOOLS || path.join(tmpdir(), 'replova-pilot-local'),
  lab = mkdtempSync(path.join(tmpdir(), 'replova-run-'))
const { default: Embedded } = await import(
  pathToFileURL(path.join(tools, 'node_modules/embedded-postgres/dist/index.js'))
)
const appPort = Number(process.env.PILOT_LOCAL_PORT || 3673)
if (!Number.isInteger(appPort) || appPort < 1024 || appPort > 65533) throw Error('Invalid fixture port.')
const apiPort = appPort + 1
const restPort = appPort + 2
const apiOrigin = 'http://127.0.0.1:' + apiPort
const userId = randomUUID(),
  password = randomBytes(20).toString('hex'),
  secret = randomBytes(40).toString('hex'),
  cron = randomUUID(),
  origin = 'http://127.0.0.1:' + appPort
const portProbe = createSocketServer()
await new Promise((ok) => portProbe.listen(0, '127.0.0.1', ok))
const databasePort = portProbe.address().port
await new Promise((ok) => portProbe.close(ok))
const pg = new Embedded({
  databaseDir: path.join(lab, 'db'),
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  postgresFlags: ['-c', 'io_method=sync'],
  port: databasePort,
  user: 'postgres',
  password,
  persistent: true,
  onLog: () => {},
  onError: console.error,
  autoRehydrateSymlinks: true,
})
const children = []
const restContainer = 'replova-fixture-' + randomUUID()
const restImage = process.env.PILOT_POSTGREST_IMAGE
let client, proxy, fd
async function close() {
  if (restImage) spawnSync('docker', ['stop', restContainer], { windowsHide: true, stdio: 'ignore' })
  for (const child of children.reverse()) {
    if (child.exitCode !== null || !child.pid) continue
    if (process.platform === 'win32')
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
      })
    else child.kill()
  }
  if (proxy?.listening) {
    proxy.closeAllConnections()
    await new Promise((ok) => proxy.close(ok))
  }
  await client?.end()
  await pg.stop()
  if (fd !== undefined) closeSync(fd)
  // The directory was allocated exclusively by mkdtemp for this invocation.
  if (
    path.dirname(path.resolve(lab)) === path.resolve(tmpdir()) &&
    path.basename(lab).startsWith('replova-run-')
  ) {
    await rm(lab, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
  }
}
async function run() {
  await pg.initialise()
  await pg.start()
  client = pg.getPgClient()
  await client.connect()
  const prelude = readFileSync('tests/sql/localSupabase.sql', 'utf8')
  await client.query(prelude)
  for (const f of readdirSync('supabase/migrations').sort())
    await client.query(
      readFileSync('supabase/migrations/' + f, 'utf8').replace(
        /CREATE EXTENSION IF NOT EXISTS pgcrypto\s*;/gi,
        '',
      ),
    )
  if(process.argv.includes('--evidence-volume') || process.argv.includes('--placement-volume')) return benchmark({origin,cron,client})
  const email = 'owner@example.invalid',
    stamp = new Date().toISOString()
  await client.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [
    userId,
    email,
  ])
  await client.query(
    "select * from provision_replova_account_workspace_internal($1,$2,'Pilot Studio','growth')",
    [userId, email],
  )
  await client.query('update accounts set terms_accepted_at=now()')
  function jwt(role, sub) {
    const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'),
      h =
        b({ alg: 'HS256', typ: 'JWT' }) +
        '.' +
        b({ role, sub, exp: Math.floor(Date.now() / 1000) + 7200 })
    return h + '.' + createHmac('sha256', secret).update(h).digest('base64url')
  }
  const service = jwt('service_role'),
    anon = jwt('anon'),
    token = jwt('authenticated', userId)
  const actor = {
    id: userId,
    email,
    aud: 'authenticated',
    role: 'authenticated',
    created_at: stamp,
    email_confirmed_at: stamp,
    app_metadata: { provider: 'email' },
    user_metadata: {},
  }
  const session = {
    access_token: token,
    refresh_token: randomUUID(),
    expires_at: Math.floor(Date.now() / 1000) + 7200,
    expires_in: 7200,
    token_type: 'bearer',
    user: actor,
  }
  fd = openSync(path.join(lab, 'services.log'), 'w')
  children.push(
    spawn(
      restImage ? 'docker' : process.env.POSTGREST_BIN ||
        path.join(tools, 'bin', process.platform === 'win32' ? 'postgrest.exe' : 'postgrest'),
      restImage ? ['run', '--rm', '--name', restContainer, '-p', '127.0.0.1:' + restPort + ':' + restPort,
        ...['PGRST_DB_URI','PGRST_DB_SCHEMAS','PGRST_DB_ANON_ROLE','PGRST_JWT_SECRET','PGRST_SERVER_PORT','PGRST_SERVER_HOST'].flatMap(name => ['-e',name]),restImage] : [],
      {
        windowsHide: true,
        stdio: ['ignore', fd, fd],
        env: {
          ...process.env,
          PATH:
            process.platform === 'win32'
              ? path.join(tools, 'node_modules/@embedded-postgres/windows-x64/native/bin') +
                ';' +
                process.env.PATH
              : process.env.PATH,
          PGRST_DB_URI: 'postgres://postgres:' + password + '@' + (restImage ? 'host.docker.internal' : '127.0.0.1') + ':' + databasePort + '/postgres',
          PGRST_DB_SCHEMAS: 'public',
          PGRST_DB_ANON_ROLE: 'anon',
          PGRST_JWT_SECRET: secret,
          PGRST_SERVER_PORT: String(restPort),
          PGRST_SERVER_HOST: restImage ? '0.0.0.0' : '127.0.0.1',
        },
      },
    ),
  )
  let failedAnalysis = false
  const volume = process.argv.includes('--volume')
  const replayIndex = process.argv.indexOf('--replay-analysis')
  const replay = replayIndex >= 0 ? sentimentReplay(process.argv[replayIndex + 1]) : null
  const sentiment = process.argv.includes('--comment-sentiment') ? commentSentimentCheck() : null
  const usageRun = process.argv.includes('--usage')
  const modelCalls = []
  const failedOnce = new Set()
  const scopedCalls = []
  const flowRun=process.argv.includes('--flow')
  const profile=process.argv.includes('--profile-navigation')
  const deviceRun=process.argv.includes('--add-device')
  const polish=process.argv.includes('--dashboard-polish')
  const publicAuth=process.argv.includes('--auth-and-preview')
  const unified=process.argv.includes('--unified-workspace')
  const phoneAndAi=process.argv.includes('--phone-and-ai')
  const trips=[]
  const approvedDashboard=process.argv.includes('--approved-dashboard')
  const contextConnectors=process.argv.includes('--context-connectors')
  const evidenceRun=contextConnectors || approvedDashboard || unified || phoneAndAi || publicAuth || polish || deviceRun || profile || flowRun || process.argv.includes('--evidence') || process.argv.includes('--website-audit')
  const connectorFixture=contextConnectors ? (await import('./contextConnectors.mjs')).googleFixture() : null
  const secondUser={...actor,id:randomUUID(),email:'second@example.invalid'}
  const secondSession={...session,user:secondUser,access_token:jwt('authenticated',secondUser.id)}
  if (evidenceRun) {
    await client.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[secondUser.id,secondUser.email])
    await client.query("select * from provision_replova_account_workspace_internal($1,$2,'Second business','growth')",[secondUser.id,secondUser.email])
  }
  proxy = createServer(async (req, res) => {
    if(profile) trips.push(req.url.split('?')[0])
    try {
      if(connectorFixture && req.url.startsWith('/fixture-google/')) return await connectorFixture.handle(req,res)
      if (evidenceRun && req.url === '/auth/v1/user' && req.headers.authorization === 'Bearer '+secondSession.access_token) {
        res.setHeader('content-type','application/json')
        return res.end(JSON.stringify(secondUser))
      }
      if (req.url === '/auth/v1/user' && req.headers.authorization === 'Bearer ' + token) {
        res.setHeader('content-type', 'application/json')
        return res.end(JSON.stringify(actor))
      }
      if (req.url === '/v1/responses') {
        let body = ''
        for await (const c of req) body += c
        const request = JSON.parse(body)
        if (connectorFixture && request.text.format.schema.properties.findings)
          return connectorFixture.respond(request,res)
        if (usageRun || ((profile || phoneAndAi || unified) && ['workspace_feedback_answer','demo_feedback_answer','dashboard_playbook_draft','operating_playbook_draft'].includes(request.text.format.name))) {
          const feature = request.text.format.name
          modelCalls.push(feature)
          const question = feature === 'auto_reply' ? '' : JSON.parse(request.input).question ?? ''
          const emptyWorkspace = feature === 'workspace_feedback_answer' && JSON.parse(request.input).records.length === 0
          const offTopic = /planet uranus|unrelated limerick/i.test(question)
          const scope = offTopic ? 'off_topic' : 'business'
          if(profile)scopedCalls.push(JSON.parse(request.input))
          await delay(process.argv.includes('--conversation-workspace') && question==='Examine the customer handoff procedure.' ? 5000 : 250)
          if (request.stream && feature === 'workspace_feedback_answer') {
            const input = JSON.parse(request.input)
            const topic = input.topics?.[0]
            const answer = process.argv.includes('--source-inspection') && input.sources?.[1] ? 'A customer reported this experience: '+input.sources[1].detail+' [S2]' : input.metrics && topic
              ? '**What needs attention**\n'+topic.name+' appears in '+topic.concern+' concerns in the selected period.\n\n**Recommendation**\nReview the supporting responses before choosing a corrective action.'
              : '**What needs attention**\n- Pickup waits drew the most complaints this week.\n  - 27 of 177 responses mentioned the wait (15.3%).\n\n**What to do next**\n- Give a pickup estimate at checkout.\n  - Check next week?s results.'
            const guidance=process.argv.includes('--business-knowledge') && input.sources?.find(s=>s.kind==='Knowledge')
            const result = JSON.stringify({ scope, answer:offTopic ? 'Unrelated answer should never be visible.' : guidance ? 'Recommended next step: '+guidance.detail : emptyWorkspace ? 'There is no customer feedback yet.' : answer, followUps: [
              'Which comments mention pickup delays?', 'How should I measure improvements to pickup time?',
            ] })
            const response = { id:'resp_dashboard_fixture', object:'response', status:'completed', model:request.model,
              output:[{id:'message_fixture',type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:result,annotations:[]}]}],
              usage:{input_tokens:12,output_tokens:9} }
            res.setHeader('Content-Type','text/event-stream')
            res.setHeader('x-request-id','req_dashboard_fixture')
            let sequence = 0
            function emit(type, value) { res.write('event: '+type+'\ndata: '+JSON.stringify({type,sequence_number:sequence++,...value})+'\n\n') }
            emit('response.created',{response:{...response,status:'in_progress',output:[]}})
            emit('response.output_item.added',{output_index:0,item:{...response.output[0],status:'in_progress',content:[]}})
            emit('response.content_part.added',{output_index:0,content_index:0,item_id:'message_fixture',part:{type:'output_text',text:'',annotations:[]}})
            for (const delta of [result.slice(0,12),result.slice(12,35),result.slice(35,132), result.slice(132)]) {
              emit('response.output_text.delta',{output_index:0,content_index:0,item_id:'message_fixture',delta})
              await delay(180)
            }
            emit('response.completed',{response})
            return res.end()
          }
          const result = feature === 'auto_reply' ? { reply: 'Thank you for visiting us.' }
            : request.text.format.schema.properties.factors && /restroom/i.test(question) ? {scope,factors:[],hypotheses:[],missing:['No independent inspection result is recorded.'],nextSteps:['Inspect the reported area according to the approved cleanliness procedure.'],followUps:[],interestTopic:'none'}
            : request.text.format.schema.properties.factors ? {scope,factors:[],hypotheses:['Pickup estimates may differ from actual collection times.'],
              missing:['The feedback does not record promised and actual pickup times or shift coverage.'],nextSteps:['Compare promised and actual collection times using the approved procedure.'],
              followUps:['Which original submissions mention collection times?'],interestTopic:'none'}
            : feature === 'operating_playbook_draft' ? {title:'Restroom cleanliness response',category:'Quality Control',objective:'Reduce repeated cleanliness complaints.',steps:['Inspect the reported area.','Record the observations and follow-up check.'],requirements:'Use the approved inspection procedure.',restrictions:'Record observations without identifying customers.',conflict:''}
            : feature === 'dashboard_playbook_draft' ? {title:'Reduce reception waits',owner_id:null,target:4,days:7,action:'Review wait times with the reception team.'}
            : feature === 'demo_feedback_answer' ? { scope, points:['Sample feedback answer.'] }
            : { scope, answer:emptyWorkspace ? 'There is no customer feedback yet.' : 'Sample answer.', followUps:[] }
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('x-request-id', 'req_fixture_' + modelCalls.length)
          return res.end(JSON.stringify({ id: 'resp_fixture', object: 'response', status: 'completed', model: request.model,
            output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(result) }] }],
            usage: { input_tokens: 12, output_tokens: 9 } }))
        }
        const input = JSON.parse(request.input)
        if (evidenceRun || process.argv.includes('--scoped-analysis')) scopedCalls.push(input.comment)
        if (volume) await delay(100)
        const inject = volume && /visit (0|17|34)$/.test(input.comment) && !failedOnce.has(input.comment)
        if (inject || (input.comment.includes('by the window') && !failedAnalysis)) {
          failedOnce.add(input.comment)
          failedAnalysis = true
          res.writeHead(429, { 'content-type': 'application/json' })
          return res.end(JSON.stringify({ error: { message: 'Fixture rate limit', type: 'rate_limit_error' } }))
        }
        const inboxFixture = process.argv.includes('--feedback-inbox') && request.text.format.name === 'local_feedback'
          ? {sentiment:'mixed',urgent:false,summary:'The customer reported a long wait and clear instructions.',themes:[
              {name:'Wait times',polarity:'concern',category:'wait-times',excerpt:'The wait at reception was long.',incidentTime:null,incidentPlace:null},
              {name:'Communication',polarity:'praise',category:'communication',excerpt:'The instructions were very clear.',incidentTime:null,incidentPlace:null},
            ]} : null
        const pickupFixture = process.argv.includes('--release-audit') && input.comment === 'Pickup was delayed.'
          ? {summary:'The customer reported a pickup delay.',sentiment:'negative',urgent:false,themes:[{name:'Wait times',polarity:'concern',category:'wait-times',excerpt:input.comment,incidentTime:null,incidentPlace:null}]} : null
        const output = pickupFixture ?? inboxFixture ?? sentiment?.response(request) ?? replay?.response(input) ?? {
          sentiment: 'negative',
          urgent: true,
          themes: [{ name: 'Pests and hygiene', excerpt: input.comment }],
        }
        res.setHeader('content-type', 'application/json')
        return res.end(
          JSON.stringify({
            id: 'sample', model: request.model,
            object: 'response',
            status: 'completed',
            output: [
              { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(output) }] },
            ],
            usage: { input_tokens: 1, output_tokens: 1 },
          }),
        )
      }
      if (!req.url.startsWith('/rest/v1/')) {
        res.writeHead(404)
        return res.end()
      }
      let body = ''
      for await (const c of req) body += c
      const h = { ...req.headers }
      delete h.host
      delete h['content-length']
      delete h.connection
      const r = await fetch('http://127.0.0.1:' + restPort + req.url.slice(8), {
        method: req.method,
        headers: h,
        body: body || undefined,
      })
      res.writeHead(
        r.status,
        Object.fromEntries(
          [...r.headers].filter(
            ([k]) =>
              !['content-length', 'content-encoding', 'transfer-encoding', 'connection'].includes(
                k,
              ),
          ),
        ),
      )
      res.end(Buffer.from(await r.arrayBuffer()))
    } catch (e) {
      res.writeHead(502)
      res.end(String(e))
    }
  })
  await new Promise((ok) => proxy.listen(apiPort, '127.0.0.1', ok))
  const site = path.join(lab, 'site')
  for (const f of [
    'app',
    'components',
    'workspace-ui',
    'public',
    'lib',
    'utils',
    'proxy.ts',
    'next.config.ts',
    'tsconfig.json',
    'package.json',
    'postcss.config.mjs',
  ])
    cpSync(f, path.join(site, f), { recursive: true })
  const devTrace = (evidenceRun && process.argv.includes('--dev')) || process.env.DASHBOARD_KIT_DEV === '1' && process.argv.includes('--dashboard-kit')
  if (evidenceRun && !devTrace) cpSync(path.join(root,'node_modules'),path.join(site,'node_modules'),{recursive:true})
  else symlinkSync(path.join(root, 'node_modules'), path.join(site, 'node_modules'), 'junction')
  const env = {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: apiOrigin,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
    SUPABASE_SERVICE_ROLE_KEY: service,
    NEXT_PUBLIC_BASE_URL: origin,
    ...(unified ? {NEXT_PUBLIC_APP_URL:origin.replace('127.0.0.1','localhost')} : {}),
    CRON_SECRET: cron,
    OPENAI_API_KEY: 'fixture-only',
    OPENAI_BASE_URL: apiOrigin + '/v1',
    NEXT_TELEMETRY_DISABLED: '1',
  }
  for (const key of [
    'GOOGLE_PLACES_API_KEY',
    'PILOT_PROVIDER_LIVE',
    'RESEND_API_KEY',
    'STRIPE_SECRET_KEY',
    'NEXT_PUBLIC_GA_ID',
  ])
    env[key] = ''
  const demoAudit = process.argv.includes('--website-audit')
  if (demoAudit) Object.assign(env, {
    ZOHO_SMTP_HOST: '127.0.0.1', ZOHO_SMTP_PORT: '3688',
    ZOHO_SMTP_USER: 'fixture', ZOHO_SMTP_PASSWORD: 'fixture',
    DEMO_FROM_EMAIL: 'organizer@example.invalid', DEMO_OWNER_EMAIL: 'owner@example.invalid',
  })
  const blockedFile=path.join(lab,'external-attempts.log')
  if (contextConnectors) Object.assign(env,{
    CONTEXT_DRIVE_CLIENT_ID:'fixture-drive',CONTEXT_DRIVE_CLIENT_SECRET:'fixture-only',
    CONTEXT_DRIVE_PICKER_KEY:'fixture-key',CONTEXT_DRIVE_PROJECT_NUMBER:'123456',
    CONTEXT_DRIVE_ENCRYPTION_KEY:randomBytes(32).toString('base64'),CONTEXT_FIXTURE_GOOGLE:apiOrigin,
  })
  if (evidenceRun) {
    // Preload in the real Next server and its workers. Count TCP egress (including SMTP)
    // before a connection is opened. Only hostnames are recorded on failure.
    const guard=path.join(lab,'loopback.cjs')
    writeFileSync(blockedFile,'')
    writeFileSync(guard,`const net=require('node:net'),original=net.Socket.prototype.connect
// Next checks npm for version metadata during the build. Give that exact read
// a local offline response. Every socket still passes through the guard below.
const actualFetch=globalThis.fetch
globalThis.fetch=async function(input,init){
 const url=new URL(typeof input==='string'||input instanceof URL?input:input.url)
 if(process.env.CONTEXT_FIXTURE_GOOGLE && ['oauth2.googleapis.com','openidconnect.googleapis.com','www.googleapis.com'].includes(url.hostname)){
   return actualFetch(process.env.CONTEXT_FIXTURE_GOOGLE+'/fixture-google/'+url.hostname+url.pathname+url.search,init)
 }
 if(url.origin==='https://registry.npmjs.org' && ['/-/package/next/dist-tags','/next','/next/latest','/next/canary'].includes(url.pathname)){
   return new Response(null,{status:503})
 }
 return actualFetch(input,init)
}
net.Socket.prototype.connect=function(...args){
 const opts=Array.isArray(args[0]) ? args[0][0] : net._normalizeArgs(args)[0], host=opts.host
 if(host && !['127.0.0.1','::1','localhost','0.0.0.0'].includes(host)){
   require('node:fs').appendFileSync(process.env.EVIDENCE_EGRESS_LOG,String(host)+' blocked\\n')
   throw Error('Rehearsal permits loopback only')
 }
 return original.apply(this,args)
}`)
    env.NODE_OPTIONS=(env.NODE_OPTIONS || '')+' --require "'+guard.split(path.sep).join('/')+'"'
    env.EVIDENCE_EGRESS_LOG=blockedFile
    env.PILOT_PROVIDER_LIVE='true'
    env.PILOT_PROVIDER_URL='https://provider.example.invalid'
    env.PILOT_PROVIDER_TOKEN='fixture-only'
  }
  if(evidenceRun && !devTrace) {
    const buildAudit=path.join(lab,'build-egress.log')
    writeFileSync(buildAudit,'')
    const builder=spawn(process.execPath,[path.join(site,'node_modules/next/dist/bin/next'),'build'],{cwd:site,env:{...env,EVIDENCE_EGRESS_LOG:buildAudit},windowsHide:true,stdio:['ignore',fd,fd]})
    children.push(builder)
    const code=await new Promise((resolve,reject)=>{builder.once('error',reject);builder.once('exit',resolve)})
    children.pop() // Readiness monitors the long-lived services. The build has finished.
    if(code!==0)throw Error('Local production build failed: '+readFileSync(path.join(lab,'services.log'),'utf8').slice(-1600))
    const blockedBuildHosts=readFileSync(buildAudit,'utf8').trim().split('\n').filter(Boolean)
    if(blockedBuildHosts.some(line=>line!=='registry.npmjs.org blocked'))throw Error('Unexpected build egress: '+blockedBuildHosts.join(', '))
    console.log('Isolated build complete. Blocked npm metadata connections: '+blockedBuildHosts.length)

  }
  children.push(
    spawn(
      process.execPath,
      [
        path.join(site, 'node_modules/next/dist/bin/next'),
        ...(evidenceRun && !devTrace ? ['start'] : ['dev','--webpack']),
        '--hostname',
        '127.0.0.1',
        '--port',
        String(appPort),
      ],
      { cwd: site, env, windowsHide: true, stdio: ['ignore', fd, fd] },
    ),
  )
  for (let i = 0; i < 90; i++) {
    if (children.some((child) => child.exitCode !== null))
      throw Error('A local rehearsal service exited: '+readFileSync(path.join(lab,'services.log'),'utf8').slice(-2400))
    try {
      const r = await fetch(origin + '/robots.txt')
      if (r.ok) break
    } catch {}
    await delay(500)
  }
  if (demoAudit) {
    await checkDemoBooking(origin)
    await checkPublicNavigation(origin)
    if (!phoneAndAi) return
  }
  if (approvedDashboard) {
    const {createClient}=await import('@supabase/supabase-js')
    const cookiesFor=s=>[{name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(s)).toString('base64url'),url:origin}]
    return (await import('./approvedDashboard.mjs')).checkApprovedDashboard({
      origin,admin:createClient(apiOrigin,service),ownerCookies:cookiesFor(session),otherCookies:cookiesFor(secondSession),
    })
  }
  if (contextConnectors) return (await import('./contextConnectors.mjs')).checkContextConnectors({
    origin,client,session,secondSession,fixture:connectorFixture,
  })
  if (unified) await (await import('./unifiedWorkspace.mjs')).checkUnifiedWorkspace({origin,session,client,secondSession,cron,newClient:()=>pg.getPgClient()})
  else if (phoneAndAi) await (await import('./phoneAndAI.mjs')).checkPhoneAndAI({origin,session,secondSession,client})
  else if (publicAuth) {
    await (await import('./authAndPreview.mjs')).checkAuthAndPreview({origin,session})
    if (deviceRun) await (await import('./addDevice.mjs')).checkAddDevice({origin,session,secondSession,client})
  }
  else if (polish) await (await import('./dashboardPolish.mjs')).checkDashboardPolish({origin,session,secondSession,client})
  else if (deviceRun) await (await import('./addDevice.mjs')).checkAddDevice({origin,session,secondSession,client})
  else if (profile) {
    if (!devTrace) await profileNavigation({origin,session,client,trips})
    if (process.argv.includes('--dashboard-kit')) {
      await (await import('./dashboardKit.mjs')).checkDashboardKit({origin,session,client})
    }
    if (process.argv.includes('--workspace-checks')) {
      await (await import('./workspaceRelease.mjs')).checkWorkspace({origin,session,secondSession,client,modelCalls,scopedCalls})
      await checkPublicNavigation(origin)
    }
  }
  else if (usageRun) await verifyUsage({ origin, session, client, modelCalls, cron })
  else if (flowRun) await rehearseFlow({origin,session,client,scopedCalls,blockedFile})
  else if (evidenceRun) await evidenceRehearsal({origin,cron,client,session,secondSession,newClient:()=>pg.getPgClient(),scopedCalls,blockedFile})
  else if (process.argv.includes('--scoped-analysis')) await scopedAnalysis({ origin, cron, client, session, scopedCalls })
  else if (sentiment) await sentiment.run({ origin, cron, client })
  else if (replay) await replay.run({ origin, cron, client })
  else if (volume) await benchmark({ origin, cron, client })
  else await rehearse({ origin, cron, session, service, client })
}
try {
  await run()
} catch (e) {
  console.error(e)
  process.exitCode = 1
} finally {
  await close()
}
