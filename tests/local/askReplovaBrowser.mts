import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { dashboardDocument } from '../../lib/dashboardDocument'
import { conversationFixtures, harborleafAnswer } from '../fixtures/askReplova.mjs'

const origin = 'http://127.0.0.1:4768'
const location = 'All locations'
const chat = conversationFixtures.flatMap((fixture,index) => {
  const thread = 'test-thread-' + index
  return fixture.turns.map((message,turn) => ({
    id: thread + '-' + turn, thread, location, q: message.q, reply: message.reply,
  }))
})
const cons = Object.fromEntries(['Slack','Homebase','Google Drive','Gmail','Google Calendar','Microsoft Teams','Outlook','Discord','iMessage']
  .map(name => [name,{status:'Unavailable',sources:[],configured:name==='Google Drive'}]))
const newQuestion = 'How do I check whether a supplier follow-up reached the team?'
const newAnswer = {
  heading:'Checking a delivery',body:'Open the delivery receipt and verify the destination and confirmation time.',
  historyTitle:'Supplier follow-up delivery',at:harborleafAnswer.at,
  trace:{scope:location,steps:[],evidence:[]},
}
const html = await dashboardDocument({
  route:'Connections',openChat:true,location,theme:'dark',workspace:'fixture',
  locations:[],
  state:{
    name:'Replova Staging Acceptance',profile:{name:'Workspace owner',logos:[]},notices:[],issues:[],devices:[],feedback:[],
    commerce:{status:'active'},cons,chat,chatViews:[],
  },
})

const browser = await chromium.launch()
try {
  for (const width of [1440,320]) {
    const page = await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'})
    const errors:string[] = []
    const actions:string[] = []
    const answer = Promise.withResolvers<void>()
    page.on('pageerror', error => { errors.push(error.message); console.error(error.stack) })
    await page.route('**/*', async route => {
      const request = route.request()
      if (request.url() === origin+'/dashboard/connections') return route.fulfill({contentType:'text/html',body:html})
      if (request.url() === origin+'/api/dashboard/workspace' && request.method()==='POST') {
        const { action } = request.postDataJSON()
        actions.push(action)
        if(action==='question'){
          await answer.promise
          return route.fulfill({json:{answer:newAnswer}})
        }
        return route.fulfill({json:{saved:true}})
      }
      return route.abort()
    })
    await page.goto(origin+'/dashboard/connections')
    const history = page.getByRole('button',{name:'Chat history',exact:true})
    for (const fixture of conversationFixtures) {
      await history.click()
      await page.locator('.threadRow').first().waitFor({timeout:3000})
      assert.deepEqual(await page.locator('.threadRow').allTextContents(),
        conversationFixtures.slice().reverse().map(row => row.title))
      const row = page.getByRole('button',{name:fixture.title,exact:true})
      const label = await row.locator('span').evaluate(el => {
        const css = getComputedStyle(el)
        return {wrap:css.whiteSpace,overflow:css.textOverflow,clipped:el.scrollWidth>el.clientWidth}
      })
      assert.equal(label.wrap,'nowrap')
      assert.equal(label.overflow,'ellipsis')
      if (width===320 && fixture===conversationFixtures.at(-1)) assert.equal(label.clipped,true)
      if (fixture===conversationFixtures[1]) assert.equal(label.clipped,false)
      await row.click()
      assert.deepEqual(await page.locator('.question').allTextContents(),fixture.turns.map(turn=>turn.q))
      assert.deepEqual(await page.locator('.answerLead').allTextContents(),fixture.turns.map(turn=>turn.reply.body))
      if (fixture!==conversationFixtures[0]) continue
      const receipt = page.locator('.receipt')
      await receipt.locator('summary').click()
      assert.doesNotMatch(await receipt.innerText(),/No supporting records found/)
      for (const step of harborleafAnswer.trace.steps) assert.match(await receipt.innerText(),new RegExp(step.command))
      for (const citation of harborleafAnswer.citations)
        assert.equal(await page.getByRole('link',{name:citation.label,exact:true}).getAttribute('href'),citation.href)
    }
    await page.waitForFunction(() => !document.querySelector('#dialog')?.hasAttribute('open'))
    assert.deepEqual([...new Set(actions)],['chat-view'],'History opening cannot request a model answer')
    await page.getByRole('button',{name:'New chat',exact:true}).click()
    const composer=page.getByRole('textbox',{name:'Message Replova'})
    await composer.fill(newQuestion)
    const persisted=page.waitForRequest(request=>request.method()==='POST'&&request.postDataJSON()?.action==='chat')
    await composer.press('Enter')
    await page.getByText('Reading workspace records…',{exact:true}).waitFor()
    assert.equal(await page.locator('.chatintro').count(),1)
    answer.resolve()
    assert.equal((await persisted).postDataJSON().fields.message.reply.historyTitle,newAnswer.historyTitle)
    assert.equal(await page.locator('[data-chat-state]').count(),0)
    await history.click()
    await page.getByRole('button',{name:newAnswer.historyTitle,exact:true}).click()
    assert.deepEqual(await page.locator('.question').allTextContents(),[newQuestion])
    assert.deepEqual(await page.locator('.answerLead').allTextContents(),[newAnswer.body])
    assert.equal(actions.filter(action=>action==='question').length,1,'Only the explicit submission requested the fixture answer')
    assert.deepEqual(errors,[])
    await page.close()
  }
  console.log('PASS saved citations and evidence, one-line History and exact full conversation reopening at desktop and mobile widths.')
} finally {
  await browser.close()
}
