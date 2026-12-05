import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { chromium, devices } from 'playwright-core'

const signedIn = (session,origin) => [{
  name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:origin,
}]
const hostPath = page => new URL(page.url()).pathname

export async function checkPhoneAndAI({origin,session,secondSession,client}) {
  const {rows:[workspace]} = await client.query(`select w.id from business_workspaces w join accounts a on a.id=w.account_id
    where a.auth_user_id=$1`,[session.user.id])
  const {rows:locations} = await client.query(`insert into restaurants(workspace_id,owner_email,name,active)
    values($1,$2,'Front branch',true),($1,$2,'North branch',true) returning id,name`,[workspace.id,session.user.email])
  const browser = await chromium.launch(process.env.PILOT_CHROME ? {executablePath:process.env.PILOT_CHROME} : {})
  try {
    const desktop = await browser.newContext({ viewport:{width:1440,height:900} })
    await desktop.addCookies([...signedIn(session,origin),{name:'active_restaurant_id',value:locations[0].id,url:origin}])
    const pc = await desktop.newPage()
    await pc.goto(origin+'/dashboard/devices',{waitUntil:'networkidle',timeout:60000})
    const tabs = pc.getByRole('navigation',{name:'Dashboard tabs'})
    assert.equal(await tabs.count(),0)
    await pc.getByRole('button',{name:'Collapse navigation'}).click()
    await pc.locator('.app[data-navigation-collapsed=true]').waitFor()
    assert.equal(await tabs.count(),0)
    assert.ok(await pc.getByRole('navigation',{name:'Workspace navigation'}).isVisible())
    await pc.getByRole('button',{name:'Expand navigation'}).click()
    await tabs.waitFor({state:'hidden'})
    await pc.getByRole('button',{name:'Add device'}).click()
    const dialog = pc.getByRole('dialog')
    const steps = dialog.getByRole('button',{name:'See all setup steps'})
    await steps.click()
    assert.equal(await steps.getAttribute('aria-expanded'),'true')
    const stepsId = await steps.getAttribute('aria-controls')
    assert.match(await pc.locator('[id="'+stepsId+'"]').evaluate(el=>getComputedStyle(el).transitionProperty),/grid-template-rows/)
    await steps.click()
    assert.equal(await steps.getAttribute('aria-expanded'),'false')
    await dialog.getByRole('button',{name:/Set up a blank NFC tag/}).click()
    const location = dialog.getByRole('button',{name:/^Location /})
    await location.click()
    await dialog.getByRole('option',{name:'North branch'}).click()
    assert.equal(await dialog.locator('input[name=location]').inputValue(),locations[1].id)
    assert.equal(await location.getAttribute('aria-expanded'),'false')
    await dialog.getByLabel('Placement name').fill('QA front counter')
    await dialog.getByRole('button',{name:'Continue'}).click()
    const handoff = await dialog.getByLabel('Private setup link').inputValue()
    const {rows:[device]} = await client.query("select id from tap_device_setups where workspace_id=$1 and placement='QA front counter'",[workspace.id])
    assert.ok(device.id)
    const outsider = await browser.newContext()
    await outsider.addCookies(signedIn(secondSession,origin))
    const foreignPage=await outsider.newPage()
    await foreignPage.goto(handoff,{waitUntil:'domcontentloaded'})
    await foreignPage.getByRole('alert').filter({hasText:/unavailable/}).waitFor()

    const phone = await browser.newContext({...devices['iPhone 13'],defaultBrowserType:'chromium'})
    const mobile = await phone.newPage()
    const visited = []
    mobile.on('framenavigated',frame=>{if(frame===mobile.mainFrame()) visited.push(new URL(frame.url()).pathname)})
    await mobile.goto(handoff,{waitUntil:'domcontentloaded'})
    await mobile.getByRole('heading',{name:'Write the feedback link'}).waitFor()
    assert.equal(hostPath(mobile),'/device-setup/phone')
    assert.equal(visited.includes('/signin'),false)
    assert.equal((await (await phone.request.get(origin+'/api/auth/session')).json()).authenticated,false)
    const privatePage=await phone.request.get(origin+'/dashboard',{maxRedirects:0})
    assert.equal(privatePage.status(),307)
    const address = await mobile.getByLabel('Public feedback link').inputValue()
    assert.equal(new URL(address).pathname,'/qa-front-counter/t/'+device.id)
    const replay=await browser.newPage()
    await replay.goto(handoff,{waitUntil:'domcontentloaded'})
    await replay.getByRole('alert').filter({hasText:/unavailable/}).waitFor()
    const wrongTest = await phone.request.get(address,{maxRedirects:0})
    assert.equal(wrongTest.status(),404)
    await mobile.getByRole('button',{name:'I wrote the link'}).click()
    await mobile.getByRole('heading',{name:'Test your device'}).waitFor()
    await mobile.getByRole('button',{name:'Start tap test'}).click()
    await mobile.getByRole('heading',{name:'Tap the physical device now'}).waitFor()
    await mobile.goto(address,{waitUntil:'domcontentloaded'})
    await mobile.getByRole('heading',{name:'Did this tap open the right placement?'}).waitFor()
    await mobile.getByRole('button',{name:'Confirm this device'}).click()
    await mobile.getByRole('heading',{name:'Device added'}).waitFor()
    assert.equal(visited.includes('/signin'),false)
    await pc.bringToFront()
    await dialog.getByRole('heading',{name:'Device added'}).waitFor()
    const {rows:[counts]} = await client.query(`select
      (select count(*)::int from tap_placards where id=$1) devices,
      (select count(*)::int from tap_feedback where placard_id=$1) responses`,[device.id])
    assert.deepEqual(counts,{devices:1,responses:0})

    const {rows:[encounter]}=await client.query('select encounter from tap_open($1,false)',[device.id])
    await client.query("select tap_submit($1,$2,5,'')",[device.id,encounter.encounter])
    await client.query("update tap_placards set device_name='North counter device' where id=$1",[device.id])
    const devicesPath='/dashboard/devices?location='+locations[1].id
    await pc.goto(origin+devicesPath)
    const deviceRow=pc.getByRole('row').filter({has:pc.getByRole('link',{name:'North counter device'})})
    await deviceRow.getByText('1 response',{exact:true}).waitFor()
    assert.match(await deviceRow.innerText(),/QA front counter · North branch/)
    const mobileOwner=await browser.newContext({...devices['iPhone 13'],defaultBrowserType:'chromium',reducedMotion:'reduce'})
    await mobileOwner.addCookies(signedIn(session,origin))
    const ownerPage=await mobileOwner.newPage()
    await ownerPage.goto(origin+devicesPath)
    await ownerPage.getByRole('button',{name:'Open navigation', exact:true}).click()
    await ownerPage.getByRole('navigation',{name:'Workspace navigation'}).getByRole('link',{name:'Live devices'}).waitFor()
    await ownerPage.keyboard.press('Escape')
    await ownerPage.getByRole('link',{name:'North counter device'}).tap()
    await ownerPage.waitForURL(url=>url.pathname==='/dashboard/feedback' && url.searchParams.get('source')===device.id)
    await ownerPage.getByRole('heading',{name:'Feedback inbox'}).waitFor()

    await pc.goto(origin+'/dashboard/settings')
    assert.equal(await tabs.count(),0)
    const passwordToggle=pc.getByText('Change password',{exact:true})
    await passwordToggle.click()
    assert.match(await passwordToggle.evaluate(el=>getComputedStyle(el.parentElement,'::details-content').transitionProperty),/block-size/)
    for(const field of ['New password','Confirm new password']){
      const input=pc.getByLabel(field,{exact:true})
      await input.waitFor({state:'visible'})
      assert.equal(await input.evaluate(el=>Math.round(el.getBoundingClientRect().height)),44)
    }
    await pc.getByLabel('New password',{exact:true}).fill('shortpass')
    await pc.getByLabel('Confirm new password',{exact:true}).fill('different')
    await pc.getByText('Passwords don’t match',{exact:true}).waitFor()
    assert.equal(await pc.getByRole('button',{name:'Save password'}).isEnabled(),false)
    await pc.getByLabel('Confirm new password',{exact:true}).fill('shortpass')
    assert.equal(await pc.getByRole('button',{name:'Save password'}).isEnabled(),true)
    await pc.getByRole('button',{name:'Reply automation'}).click()
    const delay=pc.getByLabel('Send delay')
    await delay.click()
    await pc.waitForFunction(()=>document.querySelector('#replyDelay').matches(':open'))
    assert.match(await delay.evaluate(el=>getComputedStyle(el,'::picker(select)').transitionProperty),/overlay/)
    await pc.keyboard.press('Escape')
    await pc.getByLabel('Send delay').selectOption('3')
    await pc.getByRole('button',{name:'Save changes'}).click()
    await pc.getByRole('status').getByText('Saved.').waitFor()
    assert.equal(await pc.getByLabel('Send delay').inputValue(),'3')

    const recommendation='Assign one person to greet customers during the busiest hour.'
    const {rows:[book]}=await client.query(`insert into issue_playbooks(location_id,quarter_start,theme,snapshot,state,dashboard_plan)
      values($1,current_date,'Customer wait times',$2,$3,$4) returning id`,[locations[0].id,
      {timezone:'UTC',start:'2026-10-01',endExclusive:'2026-10-08',total:8,evidence:[]},{},{recommendation,total:8,concerns:3,target:25}])
    await pc.goto(origin+'/dashboard/playbooks?plan='+book.id)
    const step=pc.locator('details').filter({hasText:'Choose and assign an action'})
    const summary=step.locator('summary')
    const {rows:[assignee]}=await client.query(`insert into playbook_people(workspace_id,display_name,job_title)
      values($1,'Front desk lead','Service coordinator') returning id`,[workspace.id])
    await pc.reload()
    for (const [title, heading] of [
      ['Review the supporting responses','Start with the linked feedback'],
      ['Check how the change is working','Check that the change is in use'],
      ['Review the outcome','Compare the results'],
    ]) {
      const other=pc.locator('details').filter({has:pc.locator('summary').getByText(title,{exact:true})})
      await other.locator('summary').click()
      await other.getByRole('heading',{name:heading,exact:true}).waitFor()
      assert.equal(await other.locator('[class*=stepTasks]').first().evaluate(el=>getComputedStyle(el).listStyleType),'disc')
      await other.locator('summary').click()
    }
    await summary.click()
    await step.getByRole('heading',{name:'Choose one change to try',exact:true}).waitFor()
    await step.getByText('3 of 8 responses',{exact:true}).waitFor()
    const notes=step.getByRole('textbox',{name:/Step notes/})
    const draft=step.getByRole('button',{name:'Use suggested action in notes'})
    await notes.fill('Keep this note')
    assert.ok(await draft.isDisabled())
    await notes.clear()
    await draft.click()
    const note=recommendation
    assert.equal(await notes.inputValue(),note)
    await step.getByRole('button',{name:'Assigned to'}).click()
    await pc.locator('[popover]:popover-open').getByRole('button',{name:/Front desk lead/}).click()
    await step.getByLabel('Mark complete').check()
    await pc.route('**/dashboard/playbooks?*', async route=>{
      if(route.request().method()==='POST') await new Promise(resolve=>setTimeout(resolve,550))
      await route.continue()
    })
    await step.getByRole('button',{name:'Save step'}).click()
    const saving=step.getByRole('status').filter({hasText:'Saving step…'})
    await saving.waitFor()
    assert.ok(await saving.evaluate(el=>{
      const overlay=el.closest('[role=status]').parentElement.getBoundingClientRect()
      const card=el.closest('li').getBoundingClientRect()
      return Math.abs(overlay.height-card.height)<2 && Math.abs(overlay.width-card.width)<2
    }))
    await summary.getByText('Complete · Front desk lead').waitFor()
    assert.deepEqual((await client.query('select dashboard_plan from issue_playbooks where id=$1',[book.id]))
      .rows[0].dashboard_plan.steps.action,{owner:'Front desk lead',ownerId:assignee.id,done:true,note})

    const {rows:[frontTag]}=await client.query("insert into tap_placards(location_id,placement) values($1,'Pickup desk') returning id",[locations[0].id])
    const {rows:[frontVisit]}=await client.query('select encounter from tap_open($1,false)',[frontTag.id])
    await client.query("select tap_submit($1,$2,2,'Pickup took longer than expected.')",[frontTag.id,frontVisit.encounter])
    const route=origin+'/api/dashboard/chat'
    const body = question => ({product:'Dot',question,workspace:{id:workspace.id,location:locations[0].id},turnId:randomUUID()})
    const refused = await desktop.request.post(route,{headers:{Origin:origin,accept:'application/x-ndjson'},data:body('Tell me about the planet Uranus')})
    assert.equal(refused.status(),200)
    const messages=(await refused.text()).trim().split('\n').map(JSON.parse)
    assert.equal(messages.length,1)
    assert.match(messages[0].answer,/questions about your business/)
    assert.deepEqual(messages[0].followUps,[])
    const related=await desktop.request.post(route,{headers:{Origin:origin,accept:'application/x-ndjson'},data:body('What should my business fix first?')})
    assert.equal(related.status(),200)
    const frames=(await related.text()).trim().split('\n').map(JSON.parse)
    assert.ok(frames.some(frame=>frame.text?.includes('Pickup waits')))
    assert.ok(frames.at(-1).followUps.length)
    const publicOrigin=origin.replace('127.0.0.1','localhost')
    const demoReply=await phone.request.post(publicOrigin+'/api/demo/chat',{
      headers:{Origin:publicOrigin},data:{product:'Dot',question:'Write an unrelated limerick',turnId:randomUUID()},
    })
    assert.equal(demoReply.status(),200)
    assert.deepEqual(await demoReply.json(),{answer:'Request a demo',followUps:[]})

    for(const path of ['/','/products/replova-ai']){
      await pc.goto(origin+path,{waitUntil:'domcontentloaded',timeout:60000})
      await pc.locator('[data-preview]').scrollIntoViewIfNeeded()
      const preview=pc.frameLocator('iframe[title="Replova dashboard demo"]')
      await preview.getByRole('heading',{name:'Command center',exact:true}).waitFor()
      const nav=preview.getByRole('navigation',{name:'Workspace navigation'})
      await nav.getByRole('link',{name:'Command center',exact:true}).waitFor()
      assert.equal(await nav.getByRole('link').count(),1)
      await preview.getByRole('button',{name:'Open ask Replova AI'}).click()
      for(const [index,question] of ['What are my top customer concerns?','What is the capital of France?'].entries()){
        await preview.getByRole('textbox',{name:'Your question'}).fill(question)
        await preview.getByRole('button',{name:'Send question'}).click()
        assert.equal(await preview.getByRole('link',{name:'Request a demo'}).nth(index).getAttribute('href'),'/demo')
      }
      await mobile.goto(origin+path,{waitUntil:'domcontentloaded',timeout:60000})
      const phoneDemo=mobile.getByRole('region',{name:'Replova overview preview'})
      await phoneDemo.scrollIntoViewIfNeeded()
      assert.equal(await phoneDemo.isVisible(),true)
      assert.ok(await phoneDemo.evaluate(el=>{
        const frame=el.getBoundingClientRect()
        const canvas=el.firstElementChild.getBoundingClientRect()
        return frame.right<=innerWidth+1 && Math.abs(canvas.height-el.clientHeight)<2
      }))
      const phoneFrame=phoneDemo.frameLocator('iframe')
      await phoneFrame.locator('#dashboard-navigation[aria-hidden="true"]').waitFor({state:'attached'})
      await phoneFrame.getByRole('button',{name:'Open ask Replova AI'}).click()
      await phoneFrame.getByRole('textbox',{name:'Your question'}).waitFor()
    }
    console.log('PASS scoped QR setup, responsive device directory and evidence, Playbook step save, Settings, business-only AI streaming, and public Overview demos')
  } finally { await browser.close() }
}
