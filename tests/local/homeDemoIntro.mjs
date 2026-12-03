import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const origin=process.argv[2] || 'http://localhost:3689'
const browser=await chromium.launch(process.env.PILOT_CHROME ? {executablePath:process.env.PILOT_CHROME} : {})
try {
  for(const width of [320,390,844,1440]) {
    const page=await browser.newPage({viewport:{width,height:850}})
    try {
      await page.addInitScript(()=>{
        if (!location.pathname.endsWith('/dashboard-preview/frame')) return
        window.intro=[]
        function sample() {
          const shell=document.querySelector('[data-overview-demo]')
          if (shell) {
            const state=[shell.dataset.navigationCollapsed,shell.dataset.assistantOpen].join('/')
            const widths=[...shell.querySelectorAll(':scope > [data-part]')].map(part=>part.getBoundingClientRect().width)
            if(widths.length===3 && widths[1]>0 && window.intro.at(-1)?.state!==state) window.intro.push({state,widths})
            if(window.intro.at(-1)?.state==='false/true') return
          }
          requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      })
      for(const path of ['/','/products/replova-core']){
        await page.goto(origin+path)
        const demo=page.locator('[data-preview]')
        await demo.scrollIntoViewIfNeeded()
        const frame=demo.frameLocator('iframe')
        const shell=frame.locator('[data-overview-demo]')
        await frame.getByRole('button',{name:'New chat',exact:true}).waitFor()
        const states=await shell.evaluate(()=>window.intro)
        assert.deepEqual(states.map(step=>step.state).slice(0,3),['true/false','false/false','false/true'])
        const [left,center,right]=states[0].widths
        assert.equal(left,0)
        assert.equal(right,0)
        assert.ok(center>1300)
        assert.equal(await frame.locator('[data-part=center]').evaluate(()=>innerWidth),1440)
        assert.ok(await demo.evaluate(el=>Math.abs(el.getBoundingClientRect().height-el.firstElementChild.getBoundingClientRect().height)<2))
        const nav=frame.getByRole('navigation',{name:'Workspace navigation'})
        const overview=nav.getByRole('link',{name:'Overview'})
        await overview.click()
        assert.equal(await nav.getByRole('link').count(),1)
        assert.equal(await frame.locator('[aria-disabled=true]').filter({hasText:'Playbooks'}).first().getAttribute('aria-disabled'),'true')
        await frame.getByRole('textbox',{name:'Your question'}).fill('What do customers say?')
        await frame.getByRole('button',{name:'Send question'}).click()
        assert.equal(await frame.getByRole('link',{name:'Request a demo'}).getAttribute('href'),'/demo')
      }
    } finally {await page.close()}
  }
  const reduced=await browser.newPage({reducedMotion:'reduce'})
  await reduced.goto(origin)
  await reduced.locator('[data-preview]').scrollIntoViewIfNeeded()
  const shell=reduced.frameLocator('iframe[title="Replova dashboard demo"]').locator('[data-overview-demo]')
  await shell.getByRole('button',{name:'New chat',exact:true}).waitFor()
  assert.equal(await shell.evaluate(el=>getComputedStyle(el).transitionDuration),'0s')
  console.log('PASS both Overview embeds, 320–1440px, full-width start, sequential rail reveal, navigation, fixed AI reply and reduced motion')
} finally {await browser.close()}
