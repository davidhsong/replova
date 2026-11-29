import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {chromium} from 'playwright-core'

export async function checkWorkspace({origin,session,secondSession,client,modelCalls,scopedCalls}) {
  assert.equal(origin,'http://127.0.0.1:3673')
  const workspace=async s=>(await client.query('select w.id from business_workspaces w join accounts a on a.id=w.account_id where a.auth_user_id=$1',[s.user.id])).rows[0].id
  const one=await workspace(session),two=await workspace(secondSession)
  const location=(await client.query('select id from restaurants where workspace_id=$1',[one])).rows[0].id
  const b=await chromium.launch()
  try {
    const context=await b.newContext({viewport:{width:1440,height:900},reducedMotion:'no-preference'})
    const authCookie=s=>({name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(s)).toString('base64url'),url:origin})
    await context.addCookies([authCookie(session)])
    const p=await context.newPage()
    const youtube=[];p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&r.url().includes('youtube'))youtube.push(r.url())})
    await p.goto(origin+'/dashboard/settings');await p.getByLabel('Workspace name').waitFor()
    assert.equal(await p.getByText('More tools',{exact:true}).count(),0)
    const open=p.getByRole('button',{name:'Open Ask Replova'}),panel=p.locator('#ask-replova-panel')
    await open.click();await panel.getByRole('button',{name:'Which themes repeat?'}).click()
    await panel.getByText(/no customer feedback yet/).waitFor()
    await p.keyboard.press('Escape');assert.ok(await open.evaluate(el=>el===document.activeElement))
    const picker=p.getByRole('combobox',{name:'Switch product'})
    for(const [product,path] of [['Dot','dot'],['Tap','tap'],['AI','playbooks']]) {
      // Dot is the default; first select another product to exercise a genuine change.
      if(await picker.inputValue()===product)await picker.selectOption(product==='AI'?'Tap':'AI')
      await picker.selectOption(product);await p.waitForURL('**/dashboard/'+path)
      await p.reload();assert.equal(await picker.inputValue(),product)
    }
    assert.equal(modelCalls.length,0)
    const {rows:[tag]}=await client.query('insert into tap_placards(location_id) values($1) returning id',[location])
    await client.query("insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status) values($1,$2,$3,4,'The team explained pickup clearly',false,'pending')",[randomUUID(),location,tag.id])
    const endpoint=origin+'/api/dashboard/chat'
    const send=(ctx,data)=>ctx.request.post(endpoint,{headers:{origin},data})
    const turn={product:'AI',workspace:{id:one,location},turnId:randomUUID(),question:'Which themes repeat?'}
    const responses=await Promise.all([send(context,turn),send(context,turn)])
    for(const r of responses)assert.equal(r.status(),200,await r.text())
    const repeat=await send(context,{...turn,question:'A different question with the same turn ID'})
    assert.equal(repeat.status(),200);assert.equal(modelCalls.length,1)
    assert.equal(scopedCalls[0].records.length,1);assert.match(scopedCalls[0].records[0].comment,/pickup/)
    await open.click();await panel.getByRole('textbox').fill('What did customers say about pickup?');await panel.getByRole('button',{name:'Send question'}).click()
    await panel.getByText('Sample answer.',{exact:false}).waitFor();assert.equal(modelCalls.length,2)
    await panel.getByRole('button',{name:'Close Ask Replova'}).click()
    await p.setViewportSize({width:390,height:844})
    await open.click();await p.waitForTimeout(240);await p.keyboard.press('Escape');await p.waitForTimeout(240)
    assert.equal(await panel.getAttribute('aria-hidden'),'true');assert.ok(await p.evaluate(()=>document.body.style.overflow!=='hidden'))
    await p.locator('button[aria-controls="dashboard-navigation"]:visible').first().click()
    await picker.selectOption('Tap');await p.waitForURL('**/dashboard/tap')
    await p.goBack();await p.waitForURL('**/dashboard/playbooks')
    assert.equal(modelCalls.length,2);assert.equal(youtube.length,0)
    const other=await b.newContext();await other.addCookies([authCookie(secondSession)])
    assert.equal((await send(other,turn)).status(),403)
    const empty=await send(other,{...turn,workspace:{id:two,location:null}})
    assert.equal(empty.status(),200);assert.match((await empty.json()).answer,/Add a location/);assert.equal(modelCalls.length,2)
    console.log('PASS two isolated tenants, product selection, empty states, paid turn deduplication, typed and preset chat, mobile sheet, zero Settings YouTube requests.')
  }finally{await b.close()}
}
