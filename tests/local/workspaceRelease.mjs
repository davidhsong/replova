import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {checkChatPresentation} from './dashboardChatPresentation.mjs'
import {chromium} from 'playwright-core'

export async function checkWorkspace({origin,session,secondSession,client,modelCalls,scopedCalls}) {
  assert.equal(origin,'http://127.0.0.1:3673')
  // Next reconstructs loopback request URLs using localhost. Use that origin in
  // the browser as well so the production same-origin check runs unchanged.
  const site=origin.replace('127.0.0.1','localhost')
  const workspace=async s=>(await client.query('select w.id from business_workspaces w join accounts a on a.id=w.account_id where a.auth_user_id=$1',[s.user.id])).rows[0].id
  const one=await workspace(session),two=await workspace(secondSession)
  const location=(await client.query('select id from restaurants where workspace_id=$1',[one])).rows[0].id
  const b=await chromium.launch()
  try {
    const context=await b.newContext({viewport:{width:1440,height:900},reducedMotion:'no-preference'})
    const authCookie=s=>({name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(s)).toString('base64url'),url:site})
    await context.addCookies([authCookie(session)])
    context.setDefaultTimeout(12000);context.setDefaultNavigationTimeout(18000)
    const p=await context.newPage()
    let latestPath=''
    p.on('framenavigated',frame=>{if(frame===p.mainFrame()){latestPath=new URL(frame.url()).pathname;console.log('QA route',latestPath)}})
    p.on('response',async response=>{if(new URL(response.url()).pathname==='/api/dashboard/chat') console.log('QA chat status',response.status(),(await response.json().catch(()=>({}))).error??'')})
    const youtube=[];p.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&r.url().includes('youtube'))youtube.push(r.url())})
    await p.addInitScript(()=>{window.panelTransitions=[];document.addEventListener('transitionend',event=>{
      if(event.target.id==='ask-replova-panel' && event.propertyName==='opacity')window.panelTransitions.push(Math.round(event.elapsedTime*1000))
    })})
    await p.goto(site+'/dashboard/settings');await p.getByLabel('Workspace name').waitFor()
    assert.equal(await p.getByText('More tools',{exact:true}).count(),0)
    const toggle=p.locator('button[aria-controls="ask-replova-panel"]')
    const open=p.getByRole('button',{name:'Open Ask Replova'}),panel=p.locator('#ask-replova-panel')
    await panel.getByRole('button',{name:'Which themes repeat?'}).click()
    await panel.getByText(/no customer feedback yet/).waitFor().catch(async error=>{throw new Error('Expected empty chat. Panel: '+(await panel.innerText()).slice(-420),{cause:error})})
    await p.keyboard.press('Escape');assert.ok(await open.evaluate(el=>el===document.activeElement))
    const picker=p.getByRole('combobox',{name:'Switch product'})
    for(const [product,path] of [['Dot','dot'],['Tap','tap'],['AI','playbooks']]) {
      // Dot is the default; first select another product to exercise a genuine change.
      if(await picker.inputValue()===product){await picker.selectOption('AI');await p.waitForURL('**/dashboard/playbooks')}
      await picker.selectOption(product);await p.waitForURL('**/dashboard/'+path)
      await p.reload();assert.equal(await picker.inputValue(),product)
    }
    assert.equal(modelCalls.length,0)
    const {rows:[tag]}=await client.query('insert into tap_placards(location_id) values($1) returning id',[location])
    await client.query("insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status) values($1,$2,$3,4,'The team explained pickup clearly',false,'pending')",[randomUUID(),location,tag.id])
    const endpoint=site+'/api/dashboard/chat'
    const send=(ctx,data)=>ctx.request.post(endpoint,{headers:{origin:site},data})
    const turn={product:'AI',workspace:{id:one,location},turnId:randomUUID(),question:'Which themes repeat?'}
    const responses=await Promise.all([send(context,turn),send(context,turn)])
    for(const r of responses)assert.equal(r.status(),200,await r.text())
    const repeat=await send(context,{...turn,question:'A different question with the same turn ID'})
    assert.equal(repeat.status(),200);assert.equal(modelCalls.length,1)
    assert.equal(scopedCalls[0].records.length,1);assert.match(scopedCalls[0].records[0].comment,/pickup/)
    await panel.getByRole('textbox').fill('What did customers say about pickup?');await panel.getByRole('button',{name:'Send question'}).click()
    await panel.getByText('Sample answer.',{exact:false}).waitFor();assert.equal(modelCalls.length,2)
    await panel.getByRole('button',{name:'Close Ask Replova'}).click()
    await p.setViewportSize({width:390,height:844})
    await p.waitForFunction(()=>getComputedStyle(document.getElementById('ask-replova-panel')).opacity==='0')
    await p.evaluate(()=>{window.panelTransitions=[]})
    await open.click()
    await p.waitForFunction(()=>window.panelTransitions.length===1)
    await p.keyboard.press('Escape')
    await p.waitForFunction(()=>window.panelTransitions.length===2)
    const times=await p.evaluate(()=>window.panelTransitions)
    assert.ok(times.every(n=>n===300),String(times))
    for(let i=0;i<2;i++){
      await open.click()
      await p.keyboard.press('Escape')
    }
    await p.waitForTimeout(320)
    assert.equal(await panel.getAttribute('aria-hidden'),'true');assert.ok(await p.evaluate(()=>document.body.style.overflow!=='hidden'))
    for(const [product,path] of [['Dot','dot'],['Tap','tap'],['AI','playbooks']]){
      await p.locator('button[aria-controls="dashboard-navigation"]:visible').first().click()
      await picker.selectOption(product);await p.waitForURL('**/dashboard/'+path)
    }
    await p.goBack();await p.waitForURL('**/dashboard/tap')
    await p.goForward();await p.waitForURL('**/dashboard/playbooks')
    await p.emulateMedia({reducedMotion:'reduce'})
    await toggle.click()
    assert.equal(await panel.evaluate(el=>getComputedStyle(el).transitionDuration),'0s')
    await p.keyboard.press('Escape')
    assert.equal(modelCalls.length,2);assert.equal(youtube.length,0)
    const other=await b.newContext();await other.addCookies([authCookie(secondSession)])
    assert.equal((await send(other,turn)).status(),403)
    const empty=await send(other,{...turn,workspace:{id:two,location:null}})
    assert.equal(empty.status(),200);assert.match((await empty.json()).answer,/Add a location/);assert.equal(modelCalls.length,2)
    const {rows:[otherLocation]}=await client.query("insert into restaurants(workspace_id,owner_email,name,active) values($1,$2,'Second site',true) returning id",[two,secondSession.user.email])
    const {rows:[otherTag]}=await client.query('insert into tap_placards(location_id) values($1) returning id',[otherLocation.id])
    await client.query("insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status) values($1,$2,$3,5,'Other site fixture',false,'pending')",[randomUUID(),otherLocation.id,otherTag.id])
    const isolated=await send(other,{...turn,turnId:randomUUID(),workspace:{id:two,location:otherLocation.id},history:[turn.turnId]})
    assert.equal(isolated.status(),200);assert.deepEqual(scopedCalls.at(-1).history,[])
    assert.deepEqual(scopedCalls.at(-1).records.map(r=>r.comment),['Other site fixture'])
    const guest=await b.newContext({javaScriptEnabled:false});const form=await guest.newPage()
    await form.goto(site+'/t/'+tag.id)
    assert.equal(await form.locator('script').count(),0)
    await form.locator('label').filter({hasText:/^4$/}).click()
    await form.getByLabel('Comment (optional)').fill('Anonymous local fixture')
    await form.getByRole('button',{name:'Send feedback'}).click()
    assert.match(await form.locator('body').innerText(),/feedback was received/)
    const presentation=await context.newPage()
    await presentation.setViewportSize({width:1520,height:860})
    await checkChatPresentation(presentation,site,{signedIn:true,output:process.env.DASHBOARD_CAPTURE_DIR})
    await presentation.setViewportSize({width:1520,height:860})
    await checkChatPresentation(presentation,site)
    console.log('PASS anonymous script-free feedback submission')
    console.log('PASS two isolated tenants, product selection, empty states, paid turn deduplication, typed and preset chat, mobile sheet, zero Settings YouTube requests.')
  }finally{await b.close()}
}
