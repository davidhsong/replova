import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const labels = ['Command center', 'Feedback inbox', 'Recurring issues', 'Playbooks', 'Live devices']
const headings = ['Command center', 'Feedback inbox', 'Recurring issues', 'Business playbooks', 'Live devices']
const paths = ['/dashboard', '/dashboard/feedback', '/dashboard/themes', '/dashboard/playbooks', '/dashboard/devices']

export async function checkDashboardKit({ origin, session, client }) {
  origin = origin.replace('127.0.0.1','localhost')
  const { rows: [workspace] } = await client.query('select id from business_workspaces where account_id=(select id from accounts where auth_user_id=$1)',[session.user.id])
  await client.query('delete from restaurants where workspace_id=$1',[workspace.id])
  const fixture = JSON.parse(await readFile(process.env.DASHBOARD_KIT_FIXTURE ?? 'tmp/dashboard-codex-kit/reference-fixture.json','utf8'))
  const locations = {}, devices = {}
  for (const loc of ['A','B']) {
    const { rows: [{ id }] } = await client.query("insert into restaurants(workspace_id,owner_email,name,active,pilot_timezone) values($1,$2,$3,true,'UTC') returning id", [workspace.id,session.user.email,'Location ' + loc])
    locations[loc] = id
  }
  for (const d of fixture.devices) {
    const { rows: [{ id }] } = await client.query("select tap_assign_device($1,null,$2,$3,$4,'UTC') id",[locations[d.loc],d.label,d.type,d.placement])
    devices[d.id] = id
  }
  const prepare = fixture.rows.map((r,i) => {
    const themes = Object.entries(r.tags).map(([key,t]) => ({
      name: fixture.topics.find(topic=>topic.key===key).name,
      excerpt: t.excerpt, polarity:t.polarity === 'praise' ? 'praise' : 'concern',
    }))
    return { device:devices[r.device], date:new Date(r.date+(r.minute ?? 720)*60000+i).toISOString(),
      rating:r.stars, comment:r.comment ?? themes.map(t=>t.excerpt).join(' '), themes }
  })
  await client.query(`insert into tap_feedback(id,location_id,placard_id,placement_id,created_at,rating,comment,is_test,analysis_status,themes)
    select gen_random_uuid(),p.location_id,p.id,p.placement_id,x.date,x.rating,x.comment,false,'ready',x.themes
      from jsonb_to_recordset($1) x(device uuid,date timestamptz,rating int,comment text,themes jsonb)
      join tap_placards p on p.id=x.device`,[JSON.stringify(prepare)])
  const browser = await chromium.launch()
  const chatOnly = process.env.DASHBOARD_KIT_CHAT_ONLY === '1'
  const scope = '?location=all&range=7&start=2026-11-24&end=2026-11-30'
  const output = process.env.DASHBOARD_KIT_OUTPUT ?? 'tmp/dashboard-codex-kit/actual'
  await mkdir(output,{recursive:true})
  try {
    for (const [width,height] of chatOnly ? [[1440,810]] : [[390,844],[1440,810]]) {
      const context = await browser.newContext({ viewport:{width,height}, reducedMotion:'reduce' })
      await context.addCookies([{name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:origin}])
      const page = await context.newPage()
      page.on('pageerror',error=>console.error('Browser error',new URL(page.url()).pathname,error.message))
      await page.goto(origin+paths[0]+scope,{waitUntil:'domcontentloaded',timeout:90000})
      const side = page.getByRole('navigation',{name:'Workspace navigation'})
      const navigation = side
      const openNavigation = async () => {
        if (width !== 1440) await page.getByRole('button',{name:'Open navigation',exact:true}).click()
      }
      if (chatOnly) {
        await checkChatAndNavigation({origin,page,top:navigation})
        break
      }
      for(const [i,label] of labels.entries()){
        await openNavigation()
        await navigation.getByRole('link',{name:label,exact:true}).click()
        await page.waitForURL(url=>url.pathname===paths[i])
        await page.getByRole('heading',{level:1,name:headings[i],exact:true}).waitFor({state:'attached'})
        await openNavigation()
        assert.equal(await navigation.getByRole('link',{name:label,exact:true}).getAttribute('aria-current'),'page')
        if (width !== 1440) await page.keyboard.press('Escape')
        await page.evaluate(()=>document.fonts.ready)
        await page.screenshot({path:output+'/'+width+'-'+i+'.png',caret:'initial'})
      }
      await openNavigation()
      await navigation.getByRole('link',{name:'Recurring issues',exact:true}).focus()
      await page.keyboard.press('Enter')
      await page.waitForURL(url=>url.pathname===paths[2])
      await page.getByRole('link',{name:'Browse feedback themes'}).click()
      await page.getByRole('heading',{name:'Pickup waits',exact:true}).waitFor()
      await page.getByRole('link',{name:'View all 27 responses'}).click()
      await page.getByText(/^27 responses/).waitFor()
      const csv = await context.request.get(origin+'/api/dashboard/feedback/export'+new URL(page.url()).search)
      assert.equal((await csv.text()).trim().split('\r\n').length,28)
      await page.goBack()
      await page.getByRole('link',{name:'Open playbook'}).waitFor()
      if(width===1440){
        await page.getByRole('link',{name:'Open playbook'}).click()
        await page.waitForURL(url=>url.pathname===paths[3])
        const locationFilters = new URL(page.url()).searchParams
        assert.notEqual(locationFilters.get('location'),'all')
        const creation = page.locator('main section').last().locator('form').first()
        await creation.getByRole('button',{name:'Create playbook'}).click()
        await page.waitForURL(url=>Boolean(url.searchParams.get('plan')))
        await page.getByText('Review the supporting responses',{exact:false}).first().click()
        await page.getByRole('button',{name:'Assigned to'}).first().click()
        await page.locator('[popover]:popover-open').getByRole('button',{name:'Workspace owner',exact:true}).click()
        await page.getByRole('textbox',{name:/Step notes/}).first().fill('Review the original responses with the shift lead.')
        await page.getByRole('button',{name:'Save step'}).first().click()
        await page.getByText('Open · Workspace owner',{exact:true}).first().waitFor()
        await page.reload()
        await page.getByText('Open · Workspace owner',{exact:true}).first().waitFor()
        await checkChatAndNavigation({origin,page,top:navigation})
      }
      await context.close()
    }
    if (!chatOnly) console.log('PASS five views at both sizes, both navbars, keyboard, history, 27-item evidence and CSV, saved assignment, streaming and ratings')
  } finally { await browser.close() }
}

async function checkChatAndNavigation({origin,page,top}) {
  await page.goto(origin+paths[0]+'?start=2026-11-24&end=2026-11-30',{waitUntil:'domcontentloaded',timeout:90000})
  const panel = page.locator('#ask-replova-panel')
  const frame = page.locator('[data-reference-dashboard=true]')
  const controls = page.locator('[aria-controls="ask-replova-panel"]')
  await page.getByRole('button',{name:'Collapse navigation',exact:true}).click()
  assert.equal(await frame.getAttribute('data-navigation-collapsed'),'true')
  await page.waitForFunction(() => Math.round(document.querySelector('#dashboard-navigation').getBoundingClientRect().width) === 58)
  assert.equal(new URL(page.url()).pathname,paths[0])
  await page.getByRole('button',{name:'Expand navigation',exact:true}).click()
  assert.equal(await frame.getAttribute('data-navigation-collapsed'),'false')
  await page.emulateMedia({reducedMotion:'no-preference'})
  await controls.click()
  await panel.getByRole('textbox').waitFor()
  await controls.click()
  await page.waitForFunction(() => {
    const panel = document.querySelector('#ask-replova-panel')
    return panel.getAttribute('aria-hidden') === 'true' && panel.getBoundingClientRect().width < 1
  })
  assert.equal(await controls.getAttribute('aria-expanded'),'false')
  await controls.click()
  await panel.getByRole('textbox').waitFor()
  assert.match(await panel.evaluate(el=>getComputedStyle(el).fontFamily),/Replova UI/)
  assert.doesNotMatch(await panel.evaluate(el=>getComputedStyle(el).fontFamily),/Montserrat/)
  const question = panel.getByRole('textbox')
  // Compile the endpoint before measuring when the fixture runs against next dev.
  if (process.env.DASHBOARD_KIT_DEV === '1') {
    await page.request.post(origin+'/api/dashboard/chat',{headers:{origin},data:{}})
  }
  const send = panel.locator('button[aria-label="Send question"]')
  await send.waitFor({state:'attached',timeout:50000})
  for (let attempts=0; attempts<5 && !(await send.isEnabled()); attempts++) {
    await question.fill('')
    await question.pressSequentially('What needs attention?',{delay:15})
  }
  const start = Date.now()
  await send.click()
  try { await panel.getByText('Thinking...',{exact:true}).waitFor({timeout:8000}) }
  catch (error) { console.error('Chat loader trace',await panel.innerText()); throw error }
  const loading = Date.now()-start
  try { await panel.getByRole('heading',{name:'What needs attention'}).waitFor({timeout:20000}) }
  catch (error) { console.error('Chat trace',await panel.innerText()); throw error }
  const first = Date.now()-start
  const stop = panel.getByRole('button',{name:'Stop answer'})
  assert.ok(await stop.isVisible())
  assert.equal(await stop.innerText(),'')
  const stopBox = await stop.boundingBox()
  const composerBox = await question.locator('..').boundingBox()
  assert.ok(stopBox.y < composerBox.y+16 && stopBox.x > composerBox.x+composerBox.width-48)
  assert.equal(await panel.getByRole('list',{name:'Suggested follow-up questions'}).count(),0)
  await top.getByRole('link',{name:'Playbooks',exact:true}).click()
  await panel.locator('ul ul').first().waitFor()
  await panel.getByRole('button',{name:'Stop answer'}).waitFor({state:'hidden'})
  assert.equal(await panel.locator('ul ul').count(),2)
  const full = Date.now()-start
  console.log('Dashboard chat lab milliseconds', JSON.stringify({loading,first,full}))
  let sentQuestion
  await page.route('**/api/dashboard/chat', route => {
    sentQuestion = route.request().postDataJSON().question
    return route.fulfill({ json:{answer:'Quick response.'} })
  })
  const suggestion = 'Which comments mention pickup delays?'
  await panel.getByRole('button',{name:suggestion,exact:true}).waitFor()
  await page.evaluate(() => {
    window.replovaFlash = false
    new MutationObserver(() => {
      if (document.querySelector('#ask-replova-panel [role="status"]')) window.replovaFlash = true
    }).observe(document.querySelector('#ask-replova-panel'),{childList:true,subtree:true})
  })
  await panel.getByRole('button',{name:suggestion,exact:true}).click()
  await panel.getByText('Quick response.',{exact:true}).waitFor()
  assert.equal(sentQuestion,suggestion)
  await page.waitForTimeout(225)
  assert.equal(await page.evaluate(()=>window.replovaFlash),false)
  await page.unroute('**/api/dashboard/chat')
  await page.route('**/api/dashboard/chat', async route => {
    await new Promise(resolve=>setTimeout(resolve,1200))
    await route.fulfill({json:{answer:'This answer was stopped.'}}).catch(()=>{})
  })
  await question.fill('Stop this answer')
  await send.click()
  await stop.click()
  await panel.getByText('Answer stopped.',{exact:false}).waitFor()
  await page.unroute('**/api/dashboard/chat')
  console.log('PASS stop square, animated rails, dashboard font stack and clickable follow-ups')
  await top.getByRole('link',{name:'Feedback inbox',exact:true}).click()
  await page.waitForURL(url=>url.pathname===paths[1])
  await page.getByRole('heading',{name:'Feedback inbox',exact:true}).waitFor()
  const rating = page.getByLabel('Rating',{exact:true})
  await rating.focus()
  const feedbackMatch = '**/dashboard/feedback?**'
  await page.route(feedbackMatch, async route => {
    if (new URL(route.request().url()).searchParams.get('rating') === '1') {
      await new Promise(resolve=>setTimeout(resolve,750))
    }
    await route.continue().catch(error => {
      if (!/already handled|has been closed|aborted/i.test(error.message)) throw error
    })
  })
  const before = Date.now()
  await rating.click()
  await page.getByRole('button',{name:'1 stars',exact:true}).click()
  const overlay = page.getByRole('status').filter({hasText:'Loading Feedback inbox results'})
  await overlay.waitFor()
  const overlayBox = await overlay.locator('..').boundingBox()
  assert.deepEqual(overlayBox,await page.locator('[data-part="center"]').boundingBox())
  assert.equal(await page.locator('[data-part="center"]').getAttribute('inert'),'')
  await overlay.waitFor({state:'hidden'})
  await page.unrouteAll({behavior:'wait'})
  await page.waitForURL(url=>url.searchParams.get('rating')==='1')
  await page.getByText(/^3 responses/).waitFor()
  assert.equal(await page.locator('main button[aria-expanded]').filter({hasText:'★ 5 / 5'}).count(),0)
  console.log('Dashboard filtered data usable ms',Date.now()-before)
  await page.locator('section[aria-label="Customer responses"] button[aria-expanded]').first().click()
  await page.getByRole('button',{name:'Mark reviewed',exact:true}).click()
  await page.getByRole('link',{name:'Reviewed',exact:true}).click()
  await page.waitForURL(url=>url.searchParams.get('review')==='reviewed')
  await page.getByText(/^1 response ·/).waitFor()
  console.log('PASS response review status persists and filters the inbox')
  const slowScope = '?location=all&range=7&start=2026-11-23&end=2026-11-30'
  await page.emulateMedia({ reducedMotion:'no-preference' })
  await page.route('**/dashboard/playbooks?**', async route => {
    await new Promise(resolve=>setTimeout(resolve,750))
    await route.continue().catch(error => {
      if (!/already handled|has been closed|aborted/i.test(error.message)) throw error
    })
  })
  await page.goto(origin+paths[0]+slowScope)
  const playbooks = top.getByRole('link',{name:'Playbooks',exact:true})
  const devices = top.getByRole('link',{name:'Live devices',exact:true})
  await playbooks.click()
  await page.waitForFunction(() => document.querySelector('nav[aria-label="Workspace navigation"] a[aria-current=page]')?.textContent==='Playbooks')
  await page.getByRole('status').filter({hasText:'Loading Playbooks'}).waitFor()
  await devices.click()
  await page.waitForURL(url=>url.pathname===paths[4])
  await page.getByRole('heading',{name:'Device directory'}).waitFor()
  await page.waitForTimeout(800)
  assert.equal(new URL(page.url()).pathname,paths[4])
  assert.equal(await playbooks.getAttribute('aria-current'),null)
  assert.equal(await devices.getAttribute('aria-current'),'page')
  await page.unrouteAll({behavior:'wait'})
  console.log('PASS delayed route loader, active navigation and rapid change of destination')

}
