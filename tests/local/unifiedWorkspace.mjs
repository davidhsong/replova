import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { checkAccessibility } from './checkAccessibility.mjs'

const viewports = [[1920,1080],[1440,900],[1280,800],[1024,768],[768,1024],[390,844]]
const sections = [
  ['command-center','/dashboard'], ['feedback-inbox','/dashboard/feedback'], ['recurring-issues','/dashboard/themes'],
  ['business-playbooks','/dashboard/playbooks'], ['live-devices','/dashboard/devices'], ['conversation','/dashboard/assistant'],
  ['business-knowledge','/dashboard/playbook'], ['workflows','/dashboard/playbooks?legacy=1'], ['settings','/dashboard/settings'],
  ['team','/dashboard/team'], ['billing','/dashboard/billing'], ['review-center','/dashboard/reviews'],
]

export async function checkUnifiedWorkspace({ origin: fixtureOrigin, session, client, secondSession, cron, newClient }) {
  const origin = fixtureOrigin.replace('127.0.0.1', 'localhost')
  const output = process.env.REPLOVA_SCREENSHOTS || 'tmp/unified-workspace/rendered'
  await mkdir(output,{ recursive:true })
  const { rows:[workspace] } = await client.query('select id from business_workspaces where account_id=(select id from accounts where auth_user_id=$1)', [session.user.id])
  const { rows:[location] } = await client.query("insert into restaurants(workspace_id,owner_email,name,active,pilot_timezone) values($1,$2,'Market Street',true,'UTC') returning id", [workspace.id,session.user.email])
  const { rows:[device] } = await client.query("select tap_assign_device($1,null,'Reception Tap','Tap','Reception','UTC') id", [location.id])
  const procedure = {
    title: 'Customer handoff', category: 'Service Delivery', status: 'active',
    description: 'Make the next step clear when a customer changes hands.',
    objective: 'Give the customer one point of contact.',
    steps: ['Introduce the next team member.', 'Confirm the request and agree on a follow-up.'],
    responsible_role_id: null, assigned_person_id: null,
  }
  await client.query('select playbook_create_procedure($1,$2,$3::jsonb,$4)',
    [workspace.id,session.user.id,JSON.stringify(procedure),'Document the handoff procedure'])
  const topics = ['Wait times','Communication','Customer support','Quality']
  for (let day = 0; day < 14; day++) {
    for (let i = 0; i < 8 + (day * 3) % 11; i++) {
      const topic = topics[(i + day) % topics.length]
      const concern = (i + day) % 5 === 0 || (topic === 'Wait times' && i % 3 === 0)
      const rating = concern ? 2 : i % 3 ? 5 : 4
      const comments = concern ? ['It took a while before someone could help me.', 'I could use a clearer update.', 'I needed help getting started.', 'The result was uneven.'] :
        ['Quick service on this visit.', 'The instructions were clear.', 'Someone helped me right away.', 'Everything was ready as expected.']
      const comment = comments[topics.indexOf(topic)]
      await client.query(`insert into tap_feedback(id,location_id,placard_id,placement_id,created_at,rating,comment,is_test,analysis_status,themes)
        select gen_random_uuid(),location_id,id,placement_id,current_date - $2::integer + interval '1 minute' * $3::integer,$4,$5,false,'ready',$6::jsonb from tap_placards where id=$1`,
        [device.id,day,i,rating,comment,JSON.stringify([{name:topic,excerpt:comment,polarity:concern?'concern':'praise'}])])
    }
  }
  const { rows: [workflow] } = await client.query(
    "select tap_quarter($1,false,false,'Wait times') id",
    [location.id],
  )
  assert.ok(workflow.id)
  const browser = await chromium.launch()
  try {
    const guest = await browser.newPage()
    await guest.goto(origin+'/dashboard/assistant',{timeout:120000})
    assert.match(new URL(guest.url()).pathname,/^\/signin/)
    await guest.close()
    const context = await browser.newContext({ reducedMotion:'reduce' })
    await context.addCookies([{name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:origin}])
    const page = await context.newPage()
    if(process.argv.includes('--release-audit')) {
      const {checkRelease}=await import('./releaseAudit.mjs')
      return await checkRelease({page,client,origin,location,device,workspace,session,secondSession,output,workflow,browser,cron,procedure,newClient})
    }
    if(process.argv.includes('--authorized-workflows')) {
      const {checkWorkflows}=await import('./authorizedWorkflows.mjs')
      return await checkWorkflows({page,client,origin,location,workspace,session,output,cron,newClient,procedure})
    }
    if(process.argv.includes('--command-center')){
      const {checkCommandCenter}=await import('./commandCenter.mjs')
      return await checkCommandCenter({page,client,origin,location,workspace,session,output,workflow})
    }
    if(process.argv.includes('--source-inspection')){
      const {checkSourceInspection}=await import('./sourceInspection.mjs')
      return await checkSourceInspection({page,client,origin,location,workspace,session,output,browser,secondSession})
    }
    if(process.argv.includes('--playbook-library')){
      const {checkPlaybookLibrary}=await import('./playbookLibrary.mjs')
      return await checkPlaybookLibrary({page,client,origin,location,device,workspace,output})
    }
    if(process.argv.includes('--corrective-actions')){
      const {checkCorrectiveActions}=await import('./correctiveActions.mjs')
      return await checkCorrectiveActions({page,origin,client,location,workspace,session,output})
    }
    if(process.argv.includes('--feedback-inbox')){
      const {checkFeedbackInbox}=await import('./feedbackInbox.mjs')
      await checkFeedbackInbox({page,browser,origin,client,secondSession,location,device,output,cron})
      if(!process.argv.includes('--recurring-issues'))return
    }
    if(process.argv.includes('--recurring-issues')){
      const {checkRecurringIssues}=await import('./recurringIssues.mjs')
      return await checkRecurringIssues({page,browser,origin,client,secondSession,location,workspace,session,device,output})
    }
    if(process.argv.includes('--business-knowledge')){
      const {checkKnowledge}=await import('./businessKnowledge.mjs')
      await checkKnowledge({page,browser,origin,client,session,secondSession,workspace,location,output})
      if(!process.argv.includes('--conversation-workspace'))return
    }
    if(process.argv.includes('--conversation-workspace')){
      const {checkConversationWorkspace}=await import('./conversationWorkspace.mjs')
      await checkConversationWorkspace({page,browser,origin,client,session,secondSession,workspace,location,output})
      if (!process.argv.includes('--dashboard-regression')) return
    }
    if (process.argv.includes('--dashboard-regression')) {
      await checkDeviceChart({ page, client, origin, location, device, output })
    }
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    for (const [width,height] of viewports) {
      await page.setViewportSize({width,height})
      for (const [name,path] of sections) {
        await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:90000})
        assert.equal(new URL(page.url()).pathname,path.split('?')[0])
        await page.locator('[data-part="center"] h1').first().waitFor({state:'attached'})
        await page.waitForFunction(() => document.getElementById('dashboard-navigation')?.getAttribute('aria-hidden') === String(innerWidth <= 1099))
        if (name === 'business-knowledge') await page.getByRole('heading',{name:'Customer handoff',exact:true}).waitFor()
        await page.evaluate(()=>document.fonts.ready)
        if (process.argv.includes('--accessibility') && (width===1440 || width===390)) {
          await checkAccessibility(page, name+' at '+width)
        }
        assert.doesNotMatch(await page.locator('body').innerText(),/Dashboard unavailable|Something went wrong|Application error/)
        if (name === 'command-center') assert.doesNotMatch(await page.locator('main').innerText(), /[+-]0\.0\b/)
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),name+' overflow at '+width)
        if (width === 1440 || width === 390 || name === 'command-center') {
          await page.screenshot({path:`${output}/${name}-${width}.jpg`,type:'jpeg',quality:86,style:'nextjs-portal{display:none!important}'})
        }
      }
      console.log('Passed authenticated routes at '+width+' × '+height)
    }
    await page.setViewportSize({width:1440,height:900})
    await page.goto(origin+'/dashboard/playbooks/'+workflow.id, {waitUntil:'networkidle'})
    const incident = 'Customers reported a delay during the handoff at reception.'
    await page.getByLabel('What happened and where?').fill(incident)
    await page.getByLabel('How will you handle it?').selectOption('internal')
    await page.getByRole('button',{name:'Save incident'}).click()
    await page.getByText(incident,{exact:true}).first().waitFor({state:'attached'})
    await page.getByRole('button',{name:'View details and provider activity'}).click()
    const activity = page.getByRole('dialog',{name:'View details and provider activity'})
    await activity.locator('article h3').first().waitFor()
    await page.screenshot({path:output+'/workflow-activity-1440.jpg',type:'jpeg',quality:86,style:'nextjs-portal{display:none!important}'})
    await activity.getByRole('button',{name:'Close panel'}).click()
    await page.goto(origin+'/dashboard',{waitUntil:'networkidle'})
    await page.keyboard.press('Control+k')
    await page.getByRole('combobox',{name:'Find a page, location or feedback'}).fill('Reception')
    await page.keyboard.press('Enter')
    await page.waitForURL('**/dashboard/feedback?**search=Reception**')
    await page.getByRole('button',{name:'Open response'}).first().click()
    await page.getByRole('button',{name:'Close response'}).waitFor()
    await page.getByRole('button',{name:'Collapse navigation'}).first().click()
    await page.reload()
    await page.locator('.app[data-navigation-collapsed=true]').waitFor()
    await page.getByRole('button',{name:'Expand navigation'}).first().click()
    await page.getByRole('navigation',{name:'Workspace navigation'}).getByRole('link',{name:'Ask Replova'}).click()
    await page.getByRole('textbox',{name:'Your question'}).fill('Which concern needs attention?')
    await page.getByRole('button',{name:'Send question'}).click()
    await page.getByText('What needs attention',{exact:true}).waitFor()
    await page.screenshot({path:output+'/conversation-answer-1440.jpg',type:'jpeg',quality:86,style:'nextjs-portal{display:none!important}'})
    await page.setViewportSize({width:390,height:844})
    await page.getByRole('button',{name:'Open navigation',exact:true}).click()
    await page.getByRole('dialog',{name:'Workspace navigation'}).waitFor()
    await page.screenshot({path:output+'/mobile-navigation.jpg',type:'jpeg',quality:86,style:'nextjs-portal{display:none!important}'})
    await page.keyboard.press('Escape')
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Open navigation')
    assert.equal(await page.locator('a[href="/dashboard/applicants"]').count(), 0)
    const privateResume = await context.request.get(origin+'/api/careers/applications/'+session.user.id+'/resume')
    assert.equal(privateResume.status(), 403)
    await page.goto(origin+'/dashboard/applicants',{waitUntil:'domcontentloaded'})
    await page.waitForURL(url => url.pathname === '/dashboard', { timeout: 90000 })
    assert.deepEqual(errors,[])
    console.log('Passed protected entry, page search, evidence disclosure, rail preference, streamed answer and mobile navigation.')
  } finally { await browser.close() }
}


async function checkDeviceChart({ page, client, origin, location, device, output }) {
  const { rows: [older] } = await client.query(
    "select tap_assign_device($1,null,'Side entrance Dot','Dot','Side entrance','UTC') id",
    [location.id],
  )
  await client.query(
    `insert into tap_feedback(id,location_id,placard_id,placement_id,created_at,rating,comment,is_test,analysis_status)
      select gen_random_uuid(),location_id,id,placement_id,current_date - 200,4,'',false,'ready'
      from tap_placards where id=$1`, [older.id],
  )
  await page.setViewportSize({width:1440,height:900})
  await page.goto(origin+'/dashboard/devices?location='+location.id+'&range=7')
  const chart = page.getByRole('region', { name:'Feedback by device' })
  await chart.getByRole('link', { name:/Side entrance Dot.*0 responses/ }).waitFor()
  await page.getByRole('button',{name:'Date range',exact:true}).click()
  await page.getByRole('button',{name:'Past year',exact:true}).click()
  await page.waitForURL(url => url.searchParams.get('range') === '365')
  await chart.getByRole('link', { name:/Side entrance Dot.*1 response/ }).waitFor()
  const bars = chart.getByRole('listitem')
  assert.equal(await bars.count(),2)
  assert.match(await bars.first().innerText(),/Reception Tap/)
  await page.screenshot({path:output+'/device-chart-desktop.jpg', type:'jpeg', quality:85})
  await page.setViewportSize({width:390,height:844})
  await checkAccessibility(page, 'device chart on a phone')
  await page.screenshot({path:output+'/device-chart-phone.jpg', type:'jpeg', quality:85})
  await chart.getByRole('link', { name:/Side entrance Dot.*1 response/ }).click()
  await page.waitForURL(url=>url.pathname==='/dashboard/feedback' && url.searchParams.get('source')===older.id)
  await page.getByRole('heading',{name:'Feedback inbox'}).waitFor()
  assert.notEqual(older.id,device.id)
  console.log('Passed actual device counts, yearly period, ranking, phone accessibility and feedback drill-down.')
}
