import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

export async function profileNavigation({origin, session, client, trips}) {
  const {rows:[workspace]}=await client.query('select id from business_workspaces where account_id=(select id from accounts where auth_user_id=$1)',[session.user.id])
  await client.query("insert into restaurants(workspace_id,owner_email,name,active) values($1,$2,'Navigation fixture',true)",[workspace.id,session.user.email])
  const browser=await chromium.launch()
  try {
    const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'})
    await context.addCookies([{name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:origin}])
    const page=await context.newPage()
    // Keep the browser, unthrottled loopback network, and empty location identical in both builds.
    const samples=[]
    for(let loop=0;loop<4;loop++){
      for(const path of ['/dashboard','/dashboard/feedback','/dashboard/playbooks','/dashboard/settings']){
        const cold=loop===0&&path==='/dashboard'
        if(!cold && !await page.locator('a:is([href="'+path+'"],[href^="'+path+'?"]):visible').count()){
          await page.getByRole('button',{name:'Open account menu'}).click()
        }
        await page.evaluate(()=>{document.addEventListener('click',()=>{
          const original=document.querySelector('main h1')?.textContent
          window.navClick=performance.now();window.navFeedback=null
          function frame(){if(document.querySelector('main [role="status"]')?.textContent.includes('Loading') || document.querySelector('main h1')?.textContent!==original){window.navFeedback=performance.now()-window.navClick;return}requestAnimationFrame(frame)}
          requestAnimationFrame(frame)
        },{once:true,capture:true})})
        const before=trips.length,start=Date.now()
        if(cold)await page.goto(origin+path,{waitUntil:'commit'})
        else await page.locator('a:is([href="'+path+'"],[href^="'+path+'?"]):visible').last().click()
        await page.waitForURL(u=>u.pathname===path)
        await page.locator('main h1').first().waitFor()
        // App Router may update the address while the destination is still loading.
        const label=path.split('/').at(-1)
        if(label!=='dashboard')await page.getByRole('heading',{level:1,name:new RegExp(label,'i')}).first().waitFor()
        else await page.waitForFunction(()=>!/^(feedback|playbooks|settings)$/i.test(document.querySelector('main h1')?.textContent.trim()||'')&&document.querySelector('main h1'))
        if(label==='settings')await page.locator('#replyDelay').waitFor()
        const usable=cold ? Date.now()-start : Math.round(await page.evaluate(()=>performance.now()-window.navClick))
        const feedback=cold ? usable : Math.min(usable,Math.round(await page.evaluate(()=>window.navFeedback??(performance.now()-window.navClick))))

        const delta=trips.slice(before)
        samples.push({path,cold,feedback,usable,auth:delta.filter(x=>x.startsWith('/auth/')).length,db:delta.filter(x=>x.startsWith('/rest/')).length})
      }
    }
    await page.goto(origin+'/resources')
    const home=page.locator('a[href="/"]:visible').first(),start=Date.now()
    await home.click();await page.getByRole('heading',{level:1,name:/Turn every feedback/i}).waitFor()
    console.log('Public navigation ms',Date.now()-start,'samples',JSON.stringify(samples))
    assert.equal(samples.length,16)
  }finally{await browser.close()}
}
