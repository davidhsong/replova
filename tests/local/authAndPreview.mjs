import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright-core'

const pause = ms => new Promise(resolve => setTimeout(resolve,ms))

async function watchSignIn(page, delay, method) {
  await page.addInitScript(() => {
    if (!location.pathname.startsWith('/signin') && !location.pathname.startsWith('/auth/link')) return
    sessionStorage.removeItem('signin-form-seen')
    new MutationObserver(() => {
      if (document.querySelector('input[autocomplete="current-password"]'))
        sessionStorage.setItem('signin-form-seen','yes')
    }).observe(document,{ childList:true, subtree:true })
  })
  await page.route('**/api/auth/session',async route => {
    if (route.request().method() === method) await pause(delay)
    await route.continue()
  })
}

export async function checkAuthAndPreview({ origin: fixtureOrigin, session }) {
  // Next normalizes loopback URLs to localhost before same-origin checks.
  const origin = fixtureOrigin.replace('127.0.0.1','localhost')
  const browser = await chromium.launch(process.env.PILOT_CHROME ? { executablePath:process.env.PILOT_CHROME } : {})
  const viewport = { width:1440,height:900 }
  const authCookie = {
    name:'sb-127-auth-token', value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'), url:origin,
  }
  try {
    const anonymous = await browser.newContext({ viewport })
    const guest = await anonymous.newPage()
    await watchSignIn(guest,600,'GET')
    await guest.goto(origin+'/signin',{waitUntil:'domcontentloaded'})
    await guest.getByText(/Checking your session/).waitFor()
    assert.equal(await guest.locator('input[autocomplete="current-password"]').count(),0)
    await guest.getByRole('heading',{name:'Sign in to Replova',exact:true}).waitFor()
    await guest.getByLabel('Email address').waitFor()

    const saved = await browser.newContext({ viewport })
    await saved.addCookies([authCookie])
    const returning = await saved.newPage()
    await watchSignIn(returning,800,'GET')
    await returning.goto(origin+'/signin?next=%2Fdashboard%2Fdevices',{waitUntil:'domcontentloaded'})
    await returning.getByText(/Checking your session/).waitFor()
    await returning.waitForURL(url=>url.pathname==='/dashboard/devices',{timeout:30000})
    assert.equal(await returning.evaluate(()=>sessionStorage.getItem('signin-form-seen')),null)
    await returning.getByRole('button',{name:'Add device'}).click()
    await returning.getByText('See all setup steps').click()
    await returning.getByText('Test and confirm.',{exact:true}).waitFor()
    await returning.keyboard.press('Escape')
    await returning.goto(origin+'/dashboard/billing',{waitUntil:'networkidle'})
    await returning.getByRole('navigation',{name:'Workspace navigation'}).waitFor()
    assert.equal(await returning.getByRole('navigation',{name:'Dashboard tabs'}).count(),0)

    for (const path of ['/signin','/auth/link']) {
      const context = await browser.newContext({ viewport })
      const page = await context.newPage()
      await watchSignIn(page,850,'POST')
      page.on('response', async response => {
        if (response.url().endsWith('/api/auth/session') && response.request().method()==='POST' && !response.ok())
          console.error('Session exchange HTTP',response.status(),(await response.json()).error)
      })
      const sessionFragment = new URLSearchParams({ access_token:session.access_token,refresh_token:session.refresh_token,type:'magiclink' })
      await page.goto(origin+path+'?next=%2Fdashboard#'+sessionFragment,{waitUntil:'domcontentloaded'})
      await page.getByText(/Checking your session/).waitFor()
      await page.waitForURL(url=>url.pathname==='/dashboard',{timeout:30000})
      assert.equal(await page.evaluate(()=>sessionStorage.getItem('signin-form-seen')),null)
      assert.equal(new URL(page.url()).hash,'')
      await context.close()
    }

    for (const path of ['/','/products/replova-ai']) {
      await guest.goto(origin+path,{waitUntil:'networkidle',timeout:60000})
      const demo = guest.getByRole('region',{name:'Interactive product demo'})
      await demo.scrollIntoViewIfNeeded()
      await guest.waitForFunction(() => ['true','done'].includes(document.querySelector('[data-preview]')?.dataset.enter ?? ''))
      if (await demo.getAttribute('data-enter') === 'true') {
        const delays = await demo.evaluate(el => ['center','navigation','assistant'].map(part =>
          parseFloat(getComputedStyle(el.querySelector('[data-part="'+part+'"]')).animationDelay)))
        assert.ok(delays[0] < delays[1] && delays[1] < delays[2])
      }
      const tabs = demo.getByRole('navigation',{name:'Dashboard tabs'})
      for (const [name, heading] of [['All Feedback','Customer feedback'],['Themes','Recurring themes'],
          ['Playbooks','Playbook library'],['Live Devices','Device directory'],['Overview','Customer experience']]) {
        await tabs.getByRole('link',{name,exact:true}).click()
        await demo.getByRole('heading',{name:heading,exact:true}).waitFor()
        assert.equal(new URL(guest.url()).pathname,path)
      }
      await demo.getByRole('button',{name:/ask replova ai/i}).first().waitFor()
      if (path === '/products/replova-ai') {
        await guest.getByRole('heading',{name:'What we’re building'}).waitFor()
        assert.equal(await guest.locator('.product-steps li').count(),3)
      } else {
        await guest.locator('.research-plaque').first().hover()
        assert.notEqual(await guest.locator('.research-plaque').first().evaluate(el=>getComputedStyle(el).boxShadow),'none')
      }
    }
    const phone = await browser.newContext({...devices['iPhone 13'],defaultBrowserType:'chromium'})
    const mobile = await phone.newPage()
    await mobile.goto(origin+'/products/replova-ai',{waitUntil:'networkidle',timeout:60000})
    const demo = mobile.getByRole('region',{name:'Interactive product demo'})
    await demo.scrollIntoViewIfNeeded()
    await demo.getByRole('button',{name:'Open navigation'}).click()
    await demo.getByRole('navigation',{name:'Workspace navigation'}).getByRole('link',{name:'Live Devices'}).click()
    await demo.getByRole('heading',{name:'Device directory'}).waitFor()
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
    console.log('PASS no sign-in form frame for saved sessions and both email-link paths, anonymous entry, device guide, Billing navigation, and animated public demos on desktop and phone')
  } finally { await browser.close() }
}
