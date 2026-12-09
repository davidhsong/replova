import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { chromium } from 'playwright-core'

const selected = 'selected_doc'
const notSelected = 'unselected_doc'
export function googleFixture() {
  const state = { version:'1', fact:'Persimmon', mode:'ok', wrongAccount:false, calls:[], prompts:[] }
  return {
    state,
    async handle(req,res) {
      const url = new URL(req.url,'http://127.0.0.1')
      state.calls.push([req.method,url.pathname])
      const json = (status,value) => { res.writeHead(status,{'Content-Type':'application/json'}); res.end(JSON.stringify(value)) }
      if (url.pathname === '/fixture-google/oauth2.googleapis.com/token') {
        let raw=''
        for await (const part of req) raw+=part
        const fields=new URLSearchParams(raw)
        if (fields.get('grant_type')==='refresh_token'&&state.mode==='revoked') return json(400,{error:'invalid_grant'})
        if (fields.get('grant_type')==='authorization_code'&&!fields.get('code_verifier')) return json(400,{error:'invalid_grant'})
        if (fields.get('code')==='fixture-picker-code')
          return json(200,{access_token:'fixture-picker-access',scope:'https://www.googleapis.com/auth/drive.file'})
        return json(200,{access_token:'fixture-access',refresh_token:'fixture-refresh',scope:'openid email https://www.googleapis.com/auth/drive.file'})
      }
      if (url.pathname === '/fixture-google/openidconnect.googleapis.com/v1/userinfo')
        return json(200,{sub:'fixture-owner',email:'owner@gmail.com',email_verified:true})
      if (url.pathname === '/fixture-google/www.googleapis.com/drive/v3/about')
        return json(200,{user:{permissionId:state.wrongAccount&&req.headers.authorization==='Bearer fixture-picker-access'?'foreign':'connected'}})
      if (req.method==='GET'&&url.pathname.includes('/drive/v3/files/')) {
        const id=url.pathname.split('/')[6]
        if (![selected,notSelected].includes(id)||state.mode==='deleted') return json(404,{error:'missing'})
        if (url.pathname.endsWith('/export')) {
          if (state.mode==='failed') return json(503,{error:'unavailable'})
          return res.end(id===selected?'Opening beacon code is '+state.fact+'.':'Conference access code is QuartzUnselected.')
        }
        return json(200,{id,name:id===selected?'Opening handbook':'Unselected handbook',mimeType:'application/vnd.google-apps.document',
          version:state.version,isAppAuthorized:true,modifiedTime:'2026-12-06T00:00:00Z'})
      }
      return json(404,{error:'unexpected request'})
    },
    respond(request,res) {
      const input=JSON.parse(request.input)
      state.prompts.push(input)
      assert.equal(request.store,false)
      const index=/opening beacon/i.test(input.question)?input.sources.findIndex(source=>source.label==='Opening handbook'):
        /local handoff/i.test(input.question)?input.sources.findIndex(source=>source.label==='Handoff.txt'):-1
      const match=index>=0?input.sources[index].text:null
      const result={scope:'business',heading:'Workspace answer',body:match||'No selected source supports that fact.',
        draft:match&&input.case?'Review the opening handbook and confirm the beacon code.':null,
        findings:match?[{text:match,source:index}]:[]}
      res.writeHead(200,{'Content-Type':'application/json','x-request-id':'req_context_fixture'})
      res.end(JSON.stringify({id:'resp_context_fixture',object:'response',status:'completed',model:request.model,
        output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(result)}]}],usage:{input_tokens:12,output_tokens:9}}))
    },
  }
}

export async function checkContextConnectors({origin,client,session,secondSession,fixture}) {
  const browser=await chromium.launch({headless:true})
  const makeContext=async identity=>{
    const context=await browser.newContext()
    context.setDefaultNavigationTimeout(120000)
    context.setDefaultTimeout(45000)
    await context.addCookies([{name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(identity)).toString('base64url'),url:origin}])
    return context
  }
  try {
    const context=await makeContext(session)
    let page=await context.newPage()
    page.on('pageerror',error=>console.error('Connector browser:',error.message))
    const settings=async()=>page.locator('#workspace-data').evaluate(el=>JSON.parse(el.textContent))
    const openDrive=()=>page.getByRole('button',{name:/Google Drive/}).first().click()
    let cancel=true, popupSelection=false
    await context.route('https://accounts.google.com/o/oauth2/v2/auth?**',route=>{
      const params=new URL(route.request().url()).searchParams
      assert.equal(params.get('code_challenge_method'),'S256')
      const callback=new URL(params.get('redirect_uri'))
      callback.searchParams.set('state',params.get('state'))
      if(params.get('trigger_onepick')==='true'){
        assert.equal(params.get('scope'),'https://www.googleapis.com/auth/drive.file')
        assert.equal(params.get('mimetypes'),'application/vnd.google-apps.document')
        assert.equal(params.get('allow_multiple'),'true')
        callback.searchParams.set('code','fixture-picker-code')
        callback.searchParams.set('picked_file_ids','selected_doc')
        if(popupSelection) return route.fulfill({contentType:'text/html',body:
          '<a target="_blank" href="'+callback.href.replaceAll('&','&amp;')+'">Select in Google</a>'})
        return route.fulfill({status:302,headers:{location:callback.href}})
      }
      assert.equal(params.get('scope'),'openid email https://www.googleapis.com/auth/drive.file')
      callback.searchParams.set(cancel?'error':'code',cancel?'access_denied':'fixture-code')
      return route.fulfill({status:302,headers:{location:callback.href}})
    })
    await page.goto(origin+'/dashboard/connections')
    const {workspace}=await settings()
    await openDrive()
    await page.getByRole('button',{name:'Connect Google Drive',exact:true}).click()
    await page.locator('#dialogStatus').getByText('Google Drive connection cancelled.',{exact:true}).waitFor()
    assert.equal((await client.query('select count(*)::int n from context_sources')).rows[0].n,0)
    cancel=false
    await page.getByRole('button',{name:'Connect Google Drive',exact:true}).click()
    await page.getByText('owner@gmail.com',{exact:true}).waitFor()
    await page.getByText('No documents selected yet.',{exact:true}).waitFor()
    assert.equal((await client.query('select count(*)::int n from context_sources')).rows[0].n,0)
    await page.goto(origin+'/dashboard/connections?drive=error')
    await page.getByText('Your connected account is still available.',{exact:false}).waitFor()
    await page.getByRole('button',{name:'Retry connection',exact:true}).click()
    await page.getByText('Google Drive connected.',{exact:true}).first().waitFor()
    assert.equal(await page.getByText('Connection attempt failed',{exact:true}).count(),0)
    fixture.state.wrongAccount=true
    await page.getByRole('button',{name:'Choose Google Docs',exact:true}).click()
    await page.getByText('Different Google account',{exact:true}).waitFor()
    assert.equal((await client.query('select count(*)::int n from context_sources')).rows[0].n,0)
    fixture.state.wrongAccount=false
    popupSelection=true
    await page.getByRole('button',{name:'Choose Google Docs',exact:true}).click()
    const selectionPopup=context.waitForEvent('page')
    await page.getByText('Select in Google',{exact:true}).click()
    const oldPage=page
    page=await selectionPopup
    await page.getByRole('heading',{name:'Review selected documents'}).waitFor()
    await oldPage.close()
    popupSelection=false
    assert.equal((await client.query('select count(*)::int n from context_sources')).rows[0].n,0)
    await page.getByRole('button',{name:'Add to workspace',exact:true}).click()
    const dialog=page.getByRole('dialog')
    const ready=()=>dialog.getByText(/Google Docs.*Ready/).waitFor()
    await ready()
    const ask=async (browserPage,question,expected)=>{
      await browserPage.goto(origin+'/dashboard/assistant')
      await browserPage.getByRole('button',{name:'New chat',exact:true}).click()
      await browserPage.locator('#chatText').fill(question)
      await browserPage.locator('#chatText').press('Enter')
      await browserPage.locator('.reply').filter({hasText:expected}).waitFor()
    }
    await ask(page,'What is the opening beacon code?','Persimmon')
    const link=await page.getByRole('link',{name:'Opening handbook',exact:true}).getAttribute('href')
    assert.match(link,/source=.*revision=/)
    assert.equal((await context.request.get(origin+link,{maxRedirects:0})).headers().location,'https://docs.google.com/document/d/selected_doc/edit')
    const other=await makeContext(secondSession)
    assert.equal((await other.request.get(origin+link,{maxRedirects:0})).status(),409)
    const otherPage=await other.newPage()
    await ask(otherPage,'What is the opening beacon code?','No selected source supports that fact.')
    assert.doesNotMatch(await otherPage.locator('.chatbody').innerText(),/Persimmon/)
    await ask(page,'What is the conference access code?','No selected source supports that fact.')
    assert.doesNotMatch(await page.locator('.chatbody').innerText(),/QuartzUnselected/)

    const setSync=async ()=>{
      await page.goto(origin+'/dashboard/connections')
      await openDrive()
      await dialog.getByRole('button',{name:'Sync now',exact:true}).click()
      await page.locator('#dialogStatus').getByText('Selected documents queued for sync.',{exact:true}).waitFor()
    }
    fixture.state.version='2'
    fixture.state.fact='Juniper'
    assert.equal((await context.request.get(origin+link,{maxRedirects:0})).status(),404)
    await page.goto(origin+'/dashboard/connections')
    await openDrive()
    await ready()
    await ask(page,'What is the opening beacon code?','Juniper')
    assert.equal((await context.request.get(origin+link,{maxRedirects:0})).status(),404)
    fixture.state.mode='failed'
    await setSync()
    await dialog.getByText(/Google Docs.*Sync failed/).waitFor()
    fixture.state.mode='ok'
    await setSync()
    await ready()

    const endpoint=origin+'/api/dashboard/workspace'
    const work=(action,fields={},extra={})=>context.request.post(endpoint,{headers:{origin},data:{workspace,action,fields,...extra}})
    const site=await (await work('location',{name:'Synthetic desk',timezone:'UTC'})).json()
    const device=await (await work('device',{name:'Beacon desk',area:'Lobby',loc:'Synthetic desk',type:'Placard'},{location:site.id})).json()
    const feedback=randomUUID()
    await client.query("insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status) values($1,$2,$3,2,'Review the opening beacon code.',false,'ready')",[feedback,site.id,device.id])
    const issue=await (await work('investigate',{},{id:feedback,location:site.id})).json()
    const turnsBeforeCount=fixture.state.prompts.length
    const counted=await work('question',{turn:randomUUID(),thread:randomUUID(),q:'How many issues are in progress?'},{location:site.id})
    const countResponse=await counted.json()
    assert.equal(counted.status(),200,JSON.stringify(countResponse))
    assert.equal(countResponse.answer.body,'There is 1 issue in progress at Synthetic desk.')
    assert.equal(fixture.state.prompts.length,turnsBeforeCount)
    await page.goto(origin+'/dashboard/playbooks/'+issue.id)
    await page.locator('[data-act="ask-issue"]').click()
    await page.locator('#chatText').fill('Draft a checklist for the opening beacon code.')
    await page.locator('#chatText').press('Enter')
    await page.getByRole('button',{name:'Review revised instruction'}).click()
    await dialog.getByRole('link',{name:'Opening handbook'}).waitFor()
    await dialog.getByRole('button',{name:'Apply revised plan'}).click()
    await dialog.waitFor({state:'hidden'})
    await page.goto(origin+'/dashboard/connections')
    await openDrive()
    await dialog.getByRole('button',{name:'Remove',exact:true}).click()
    await dialog.getByText('No documents selected yet.').waitFor()
    const blocked=await work('approve',{},{id:issue.id,location:site.id,version:1})
    assert.equal(blocked.status(),409,await blocked.text())
    assert.equal((await client.query('select * from dashboard_internal_tasks where issue_id=$1',[issue.id])).rowCount,0)
    await ask(page,'What is the opening beacon code?','No selected source supports that fact.')
    assert.doesNotMatch(await page.locator('.chatbody').innerText(),/Juniper/)
    assert.ok(!fixture.state.calls.some(([,url])=>url.includes(notSelected)))
    assert.ok(fixture.state.calls.every(([method,url])=>method==='GET'||url.endsWith('/token')))

    await page.goto(origin+'/dashboard/connections')
    await openDrive()
    await dialog.getByRole('button',{name:'Choose Google Docs',exact:true}).click()
    await dialog.getByRole('button',{name:'Add to workspace'}).click()
    await ready()
    fixture.state.mode='revoked'
    await setSync()
    await dialog.getByRole('button',{name:'Reconnect Google Drive'}).waitFor()
    await dialog.getByText(/Google Docs.*Unavailable/).waitFor()
    await dialog.getByRole('button',{name:'Disconnect',exact:true}).click()
    await dialog.getByRole('button',{name:'Disconnect Google Drive',exact:true}).click()
    await dialog.getByText('No documents selected yet.').waitFor()
    await page.goto(origin+'/dashboard/connections')
    await page.locator('#workspaceDocumentDrop').evaluate(target=>{
      const dataTransfer=new DataTransfer()
      dataTransfer.items.add(new File(['Local handoff code is saffron.'],'Handoff.txt',{type:'text/plain'}))
      target.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer}))
    })
    const document=page.getByRole('link',{name:'Handoff.txt',exact:true})
    await document.waitFor()
    const documentLink=await document.getAttribute('href')
    assert.equal((await other.request.get(origin+documentLink)).status(),409)
    const chatSave = page.waitForResponse(response => {
      if (response.url() !== endpoint || response.request().method() !== 'POST') return false
      const body = response.request().postDataJSON()
      return body?.action === 'chat' && body.fields?.message?.q === 'What is the local handoff code?'
    })
    await ask(page,'What is the local handoff code?','saffron')
    assert.match(await (await context.request.get(origin+documentLink)).text(),/saffron/)
    const savedChat = await chatSave
    assert.ok(savedChat?.ok())
    const { fields, location } = savedChat.request().postDataJSON()
    const thread = fields.message.thread
    await page.getByRole('button',{name:'Chat history',exact:true}).click()
    const deleteChat = dialog.locator('[data-act="delete-chat-review"][data-ref="'+thread+'"]')
    await deleteChat.click()
    await dialog.getByRole('heading',{name:'Delete this chat?'}).waitFor()
    await dialog.getByRole('button',{name:'Cancel',exact:true}).click()
    await deleteChat.click()
    await dialog.getByRole('button',{name:'Delete chat',exact:true}).click()
    await dialog.getByRole('heading',{name:'Chat history'}).waitFor()
    await deleteChat.waitFor({state:'hidden'})
    assert.equal((await work('chat', fields, { location })).status(), 410)
    assert.equal((await client.query("select count(*)::int n from dashboard_chat_messages where message->>'thread'=$1",[thread])).rows[0].n,0)
    await page.goto(origin+'/dashboard/connections')
    await page.getByRole('button',{name:'Remove',exact:true}).click()
    await page.getByRole('button',{name:'Remove document',exact:true}).click()
    await page.getByText('No uploaded documents yet.',{exact:true}).waitFor()
    assert.equal((await context.request.get(origin+documentLink)).status(),404)
    assert.equal((await client.query('select count(*)::int n from context_sources')).rows[0].n,0)
    console.log('PASS browser Drive consent, citations, unselected and foreign sources, resync, failed and revoked access, removal, and blocked pending action.')
  } finally {
    await browser.close()
  }
}
