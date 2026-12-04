import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { checkAccessibility } from './checkAccessibility.mjs'

const origin = process.argv[2] || 'http://127.0.0.1:3711'
assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname))
const folder = process.env.REPLOVA_SCREENSHOTS || 'tmp/unified-workspace/rendered'
await mkdir(folder,{recursive:true})
const browser = await chromium.launch()
try {
  const page = await browser.newPage({reducedMotion:'reduce'})
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const capture = (name,fullPage=false) => page.screenshot({path:folder+'/'+name+'.jpg',type:'jpeg',quality:85,fullPage,style:'nextjs-portal{display:none!important}'})
  for (const [width,height] of [[1920,1080],[1440,900],[1280,800],[1024,768],[768,1024],[390,844]]) {
    await page.setViewportSize({width,height})
    await page.goto(origin,{waitUntil:'networkidle',timeout:90000})
    const preview = page.frameLocator('iframe[title="Replova dashboard demo"]')
    await preview.getByRole('heading',{name:'Command center',exact:true}).waitFor({state:'visible'})
    await page.evaluate(()=>document.fonts.ready)
    if (process.argv.includes('--accessibility') && (width===1440 || width===390)) {
      await checkAccessibility(page,'Homepage at '+width)
      await checkAccessibility(page.frames().find(frame=>new URL(frame.url()).pathname==='/dashboard-preview/frame'),'Sample Command Center at '+width)
    }
    assert.equal(await page.locator('h1').innerText().then(s=>s.replace(/\s+/g,' ')),'Turn feedback into repeat business.')
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    await capture('homepage-'+width)
    if (width===1440 || width===390) {
      for (const img of await page.locator('main img:visible').all()) {
        await img.scrollIntoViewIfNeeded()
        await img.evaluate(el=>el.decode())
      }
      await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
      await capture('homepage-full-'+width,true)
    }
    if (width===1440) {
      for (const label of ['Products','Solutions','Resources','Company']) {
        const toggle = page.getByRole('button',{name:label,exact:true})
        await toggle.focus()
        await page.keyboard.press('ArrowDown')
        await page.waitForFunction(()=>document.activeElement?.matches('.nav-popover a'))
        if (process.argv.includes('--accessibility')) await checkAccessibility(page,label+' menu')
        await capture('navigation-'+label.toLowerCase())
        await page.keyboard.press('Escape')
        assert.equal(await toggle.evaluate(el=>el===document.activeElement),true)
      }
      for (const label of ['Recurring issues','Business knowledge','Business playbooks','Command center','Tap-to-feedback']) {
        await page.getByRole('button',{name:new RegExp(label,'i')}).click()
        assert.equal(await page.locator('#feature-visual img').evaluate(el=>el.complete && el.naturalWidth>0 || el.decode().then(()=>true)),true)
      }
      assert.equal(await page.locator('.home-close').getByRole('link',{name:'Request a demo'}).getAttribute('href'),'/demo')
    }
    if (width===390) {
      await page.getByRole('button',{name:'Open navigation menu'}).click()
      await page.getByRole('dialog',{name:'Mobile navigation'}).getByRole('button',{name:'Solutions'}).click()
      if (process.argv.includes('--accessibility')) await checkAccessibility(page,'Mobile navigation')
      await capture('navigation-mobile')
      await page.keyboard.press('Escape')
      assert.equal(await page.getByRole('button',{name:'Open navigation menu'}).getAttribute('aria-expanded'),'false')
    }
    console.log('Passed homepage at '+width+' × '+height)
  }
  assert.deepEqual(errors,[])
} finally { await browser.close() }
