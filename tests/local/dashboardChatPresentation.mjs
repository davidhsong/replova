import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

/** Exercises the real shell and composer with deterministic service responses. */
export async function checkChatPresentation(page, site, { signedIn = false, output } = {}) {
  if (!signedIn) {
    let calls=0
    const count=request=>{if (new URL(request.url()).pathname.endsWith('/chat')) calls++}
    page.on('request',count)
    try {
      await page.goto(site)
      await page.locator('[data-preview]').scrollIntoViewIfNeeded()
      const preview=page.frameLocator('iframe[title="Replova dashboard demo"]')
      await preview.getByRole('button',{name:'Open ask Replova AI'}).click()
      const panel=preview.locator('#ask-replova-panel')
      await panel.getByRole('button',{name:'Which themes repeat?'}).click()
      await panel.getByRole('textbox').fill('What should I improve?')
      await panel.getByRole('button',{name:'Send question'}).click()
      await panel.getByRole('link',{name:'Request a demo'}).nth(1).waitFor()
      assert.deepEqual(await panel.getByRole('link',{name:'Request a demo'}).allTextContents(),['Request a demo','Request a demo'])
      assert.equal(calls,0)
    } finally { page.off('request',count) }
    return
  }
  const endpoint = signedIn ? '/api/dashboard/chat' : '/api/demo/chat'
  let calls = 0
  const ids = []
  let delay = 1600
  let fail = false
  await page.route('**' + endpoint, async route => {
    calls++
    const turn = route.request().postDataJSON()
    ids.push(turn.turnId)
    // Hold this request until the browser aborts it with the Stop control.
    if (turn.question === 'Stop this answer') return
    await new Promise(resolve => setTimeout(resolve, delay))
    await route.fulfill({json: fail ? {error:'Please try again.'} : {answer:'- The most frequent theme is pickup.\n- Two respondents mentioned clearer instructions.'}, status:fail ? 503 : 200})
  })
  try {
    await page.goto(site + (signedIn ? '/dashboard' : '/'))
    const root = signedIn ? page.locator('.app[data-assistant-open]') : page.locator('[data-preview]')
    await root.scrollIntoViewIfNeeded()
    await page.evaluate(() => document.fonts.ready)
    const panel = root.locator('#ask-replova-panel')
    const send = panel.getByRole('button',{name:'Send question'})
    const input = panel.getByRole('textbox')
    const pending = panel.getByText('Thinking...', {exact:true})
    const toggle = root.locator('button[aria-controls="ask-replova-panel"]')
    await toggle.click()
    await panel.getByRole('heading',{name:'What would you like to improve?'}).waitFor()
    assert.equal(await toggle.innerText(),'Ask Replova')
    if (signedIn) {
      await page.waitForFunction(() => {
        const p = document.querySelector('#ask-replova-panel').getBoundingClientRect()
        return p.width >= 320 && p.width <= 380 && Math.abs(p.right - innerWidth) <= 10
      })
      assert.match(await page.locator('main h1').first().evaluate(h => getComputedStyle(h).fontFamily), /Replova Editorial/)
    }
    if (output && signedIn) {
      await mkdir(output,{recursive:true})
      await page.screenshot({path:path.join(output,'signed-in.png')})
    }
    await input.fill('An unsent draft')
    await panel.getByRole('button',{name:'Which themes repeat?'}).dblclick()
    await pending.waitFor()
    assert.equal(await input.inputValue(),'')
    assert.equal(await pending.locator('i').count(),9)
    await toggle.click()
    await toggle.click()
    await panel.getByText(/The most frequent theme/).first().waitFor()
    assert.equal(await panel.getByRole('listitem').count(),2)
    assert.equal(calls,1)
    delay = 100
    await input.fill('What should I improve?')
    await input.press('Shift+Enter')
    await input.pressSequentially('Explain why.')
    assert.equal(await input.inputValue(),'What should I improve?\nExplain why.')
    await input.press('Enter')
    await input.evaluate(el => el.form.requestSubmit())
    await panel.getByText(/The most frequent theme/).nth(1).waitFor()
    assert.equal(calls,2)
    fail = true
    await input.fill('What did customers mention?')
    await send.click()
    const retry = panel.getByRole('button',{name:'Retry'})
    await retry.waitFor()
    assert.equal(await pending.count(),0)
    fail = false
    await retry.click()
    await panel.getByText(/The most frequent theme/).nth(2).waitFor()
    assert.equal(calls,4)
    assert.equal(ids[2],ids[3])
    await page.setViewportSize({width:390,height:700})
    await page.emulateMedia({reducedMotion:'reduce'})
    if (signedIn) {
      await page.waitForFunction(()=>document.querySelector('[aria-controls="ask-replova-panel"]').getAttribute('aria-expanded')==='false')
      await toggle.click()
    }
    await input.fill('A draft on the phone')
    // Emulate the reduced visual viewport while the software keyboard is visible.
    await page.setViewportSize({width:390,height:410})
    if (!signedIn) await root.scrollIntoViewIfNeeded()
    await page.waitForFunction(() => document.querySelector('#ask-replova-panel').getBoundingClientRect().bottom <= 411)
    const box = await send.boundingBox()
    assert.ok(box.y + box.height <= 411 && box.y >= 0)
    assert.equal(await panel.evaluate(el=>getComputedStyle(el).transitionDuration),'0s')
    await page.keyboard.press('Escape')
    assert.equal(await toggle.getAttribute('aria-expanded'),'false')
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-controls')==='ask-replova-panel')
    await toggle.click()
    assert.equal(await panel.getByText(/The most frequent theme/).count(),3)
    assert.equal(calls,4)
    delay = 500
    await input.fill('Stop this answer')
    await input.press('Enter')
    await panel.getByRole('button',{name:'Stop answer'}).click()
    await panel.getByText('Answer stopped.',{exact:false}).waitFor()
    assert.equal(await pending.count(),0)
    assert.equal(calls,5)
    console.log('PASS',signedIn?'workspace':'homepage','preset, typed and button submit, 1.6s pending, fast answer, error/retry, retained conversation, mobile keyboard and reduced motion')
  } finally {
    await page.unroute('**'+endpoint)
  }
}
