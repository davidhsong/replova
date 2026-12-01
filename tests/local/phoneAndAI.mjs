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
    assert.equal(new URL(address).pathname,'/t/'+device.id)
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
    const demoRefusal=await phone.request.post(publicOrigin+'/api/demo/chat',{
      headers:{Origin:publicOrigin},data:{product:'Dot',question:'Write an unrelated limerick',turnId:randomUUID()},
    })
    assert.equal(demoRefusal.status(),200)
    assert.match((await demoRefusal.json()).answer,/questions about your business/)

    for(const path of ['/','/products/replova-ai']){
      await pc.goto(origin+path,{waitUntil:'networkidle',timeout:60000})
      const preview=pc.getByRole('region',{name:'Replova overview preview'})
      await preview.getByRole('heading',{name:'From feedback to action'}).waitFor()
      assert.equal(await preview.getByRole('navigation').count(),0)
      assert.equal(await preview.getByRole('textbox').count(),0)
      await mobile.goto(origin+path,{waitUntil:'networkidle',timeout:60000})
      assert.equal(await mobile.getByRole('region',{name:'Replova overview preview'}).isVisible(),false)
    }
    console.log('PASS scoped QR phone setup without sign-in, one-use handoff, device confirmation, animated menus, business-only AI streaming and demo refusals, and desktop-only public overview')
  } finally { await browser.close() }
}
