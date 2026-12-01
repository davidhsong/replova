import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const labels = ['Overview', 'All Feedback', 'Themes', 'Playbooks', 'Live Devices']
const paths = ['/dashboard', '/dashboard/feedback', '/dashboard/themes', '/dashboard/playbooks', '/dashboard/devices']

export async function checkDashboardKit({ origin, session, client }) {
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
      const top = page.getByRole('navigation',{name:'Dashboard tabs'})
      const side = page.getByRole('navigation',{name:'Workspace navigation'})
      if (chatOnly) {
        await checkChatAndNavigation({origin,page,top})
        break
      }
      for(const [i,label] of labels.entries()){
        const bar = width===1440 && i % 2 === 1 ? side : top
        await bar.getByRole('link',{name:label,exact:true}).click()
        await page.waitForURL(url=>url.pathname===paths[i])
        await page.getByRole('heading',{level:1,name:label,exact:true}).waitFor({state:'attached'})
        assert.equal(await top.getByRole('link',{name:label,exact:true}).getAttribute('aria-current'),'page')
        if(width===1440) assert.equal(await side.getByRole('link',{name:label,exact:true}).getAttribute('aria-current'),'page')
        await page.evaluate(()=>document.fonts.ready)
        await page.screenshot({path:output+'/'+width+'-'+i+'.png',caret:'initial'})
      }
      await top.getByRole('link',{name:'Themes',exact:true}).focus()
      await page.keyboard.press('Enter')
      await page.waitForURL(url=>url.pathname===paths[2])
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
        await creation.getByLabel('Playbook name').fill('Reduce pickup waits')
        await creation.getByRole('button',{name:'Create playbook'}).click()
        await page.getByRole('heading',{name:'Reduce pickup waits'}).waitFor()
        await page.getByText('Review the supporting responses',{exact:false}).first().click()
        await page.getByLabel('Assigned to').first().fill('Shift lead')
        await page.getByRole('button',{name:'Save step'}).first().click()
        await page.getByText('Shift lead',{exact:true}).first().waitFor()
        await page.reload()
        await page.getByText('Shift lead',{exact:true}).first().waitFor()
        await checkChatAndNavigation({origin,page,top})
      }
      await context.close()
    }
    if (!chatOnly) console.log('PASS five views at both sizes, both navbars, keyboard, history, 27-item evidence and CSV, saved assignment, streaming and ratings')
  } finally { await browser.close() }
}

async function checkChatAndNavigation({origin,page,top}) {
  await page.goto(origin+paths[0]+'?start=2026-11-24&end=2026-11-30',{waitUntil:'domcontentloaded',timeout:90000})
  const panel = page.locator('#ask-replova-panel')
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
  assert.ok(await panel.getByRole('button',{name:'Stop answer'}).isVisible())
  await top.getByRole('link',{name:'Playbooks',exact:true}).click()
  await panel.locator('ul ul').first().waitFor()
  await panel.getByRole('button',{name:'Stop answer'}).waitFor({state:'hidden'})
  assert.equal(await panel.locator('ul ul').count(),2)
  const full = Date.now()-start
  console.log('Dashboard chat lab milliseconds', JSON.stringify({loading,first,full}))
  await page.route('**/api/dashboard/chat', route => route.fulfill({ json:{answer:'Quick response.'} }))
  await page.evaluate(() => {
    window.replovaFlash = false
    new MutationObserver(() => {
      if (document.querySelector('#ask-replova-panel [role="status"]')) window.replovaFlash = true
    }).observe(document.querySelector('#ask-replova-panel'),{childList:true,subtree:true})
  })
  await question.fill('Quick check')
  await send.click()
  await panel.getByText('Quick response.',{exact:true}).waitFor()
  await page.waitForTimeout(225)
  assert.equal(await page.evaluate(()=>window.replovaFlash),false)
  await page.unroute('**/api/dashboard/chat')
  await top.getByRole('link',{name:'All Feedback',exact:true}).click()
  await page.waitForURL(url=>url.pathname===paths[1])
  await page.getByRole('heading',{name:'Customer feedback',exact:true}).waitFor()
  const rating = page.getByLabel('Rating',{exact:true})
  await rating.focus()
  const before = Date.now()
  await rating.selectOption('1')
  await page.waitForURL(url=>url.searchParams.get('rating')==='1')
  await page.getByText(/^3 responses/).waitFor()
  assert.equal(await page.locator('main summary').filter({hasText:'★ 5 / 5'}).count(),0)
  console.log('Dashboard filtered data usable ms',Date.now()-before)
  await page.locator('section[aria-label="Customer responses"] details summary').first().click()
  await page.getByRole('button',{name:'Mark reviewed',exact:true}).click()
  await page.getByRole('link',{name:'Reviewed',exact:true}).click()
  await page.waitForURL(url=>url.searchParams.get('review')==='reviewed')
  await page.getByText(/^1 responses/).waitFor()
  console.log('PASS response review status persists and filters the inbox')
  const slowScope = '?location=all&range=7&start=2026-11-23&end=2026-11-30'
  await page.emulateMedia({ reducedMotion:'no-preference' })
  await page.route('**/dashboard/themes?**', async route => {
    await new Promise(resolve=>setTimeout(resolve,750))
    await route.continue()
  })
  await page.goto(origin+paths[0]+slowScope)
  const themes = top.getByRole('link',{name:'Themes',exact:true})
  const devices = top.getByRole('link',{name:'Live Devices',exact:true})
  await themes.click()
  await page.waitForFunction(() => [...document.querySelectorAll('a[aria-current="page"]')]
    .filter(a=>a.textContent==='Themes').length===2)
  await page.getByRole('status').filter({hasText:'Loading dashboard'}).waitFor()
  await devices.click()
  await page.waitForURL(url=>url.pathname===paths[4])
  await page.getByRole('heading',{name:'Device directory'}).waitFor()
  await page.waitForTimeout(800)
  assert.equal(new URL(page.url()).pathname,paths[4])
  assert.equal(await themes.getAttribute('aria-current'),null)
  assert.equal(await devices.getAttribute('aria-current'),'page')
  await page.unroute('**/dashboard/themes?**')
  console.log('PASS delayed route loader, both active indicators and rapid change of destination')

}
