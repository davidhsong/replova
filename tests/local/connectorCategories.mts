import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { dashboardDocument } from '../../lib/dashboardDocument'

const origin = 'http://127.0.0.1:4871'
const calendar = { id:'fixture-calendar', title:'Fixture calendar', timezone:'America/Los_Angeles' }
const connection = {
  status:'Disconnected', configured:true, email:'owner@example.invalid', selected:null as typeof calendar | null,
  sync:null as number | null,
}
const model = {
  route:'Connections', workspace:'local-fixture', locations:[], location:'All locations', theme:'dark',
  state:{
    name:'Fixture', clock:Date.now(), locs:[], feedback:[], issues:[], profile:{name:'Workspace owner',logos:[]},
    devices:[], notices:[], chat:[], chatViews:[], commerce:{status:'active'},
    cons:{
      'Google Calendar':connection, 'Google Drive':{status:'Connected'}, Gmail:{status:'Connected'},
      YouTube:{status:'Manage',href:'/dashboard/youtube'}, 'Google Business Profile':{status:'Unavailable'},
      Slack:{status:'Connected'}, Homebase:{status:'Unavailable'}, Outlook:{status:'Unavailable'},
      Discord:{status:'Unavailable'}, 'Microsoft Teams':{status:'Unavailable'}, iMessage:{status:'Unavailable'},
    },
  },
}

const browser = await chromium.launch()
try {
  for (const viewport of [{width:1280,height:850},{width:390,height:844}]) {
    const page = await browser.newPage({viewport,reducedMotion:'reduce'})
    const requests: string[] = []
    const errors: string[] = []
    connection.status='Disconnected'
    connection.selected=null
    connection.sync=null
    page.on('pageerror',error=>errors.push(error.message))
    await page.route(origin+'/**', async route=>{
      const path = new URL(route.request().url()).pathname
      if (path==='/dashboard/connections')
        return route.fulfill({contentType:'text/html',body:await dashboardDocument(model)})
      if (path==='/api/dashboard/workspace') return route.fulfill({json:model})
      if (path==='/api/dashboard/connections/calendar') {
        const body=route.request().postDataJSON()
        requests.push(body.action)
        if (body.action==='choices') return route.fulfill({json:{calendars:[calendar]}})
        assert.deepEqual(body,{workspace:model.workspace,action:'select',id:calendar.id})
        Object.assign(connection,{selected:calendar,sync:Date.now(),status:'Connected'})
        return route.fulfill({json:{selected:calendar.id,synced:true}})
      }
      return route.fulfill({status:404,body:''})
    })
    await page.goto(origin+'/dashboard/connections')
    assert.deepEqual(await page.locator('.appGroup h2').allTextContents(),
      ['Google','Messaging','Future integrations'])
    const available=page.getByRole('region',{name:'Available integrations'})
    const google=available.getByRole('region',{name:'Google',exact:true})
    for(const name of ['Google Drive','Gmail','Google Calendar'])
      await google.getByRole('button',{name:new RegExp(name)}).waitFor()
    assert.equal(await google.getByRole('link',{name:/YouTube/}).getAttribute('href'),'/dashboard/youtube')
    await available.getByRole('button',{name:/Slack/}).waitFor()
    const future=page.getByRole('region',{name:'Future integrations'})
    assert.deepEqual(await future.locator('h3').allTextContents(),['Toast','Homebase','Google Business Profile'])
    assert.equal(await future.locator('a, button').count(),0)
    assert.equal(await page.locator('.appCard').filter({hasText:/Outlook|Discord|Microsoft Teams|iMessage/}).count(),0)
    const cards=page.locator('.appCard')
    const logos=await page.evaluate(async ()=>{
      const images=Array.from(document.querySelectorAll<HTMLImageElement>('.appCard img'))
      await Promise.all(images.map(image=>image.decode()))
      return images.map(image=>image.naturalWidth)
    })
    assert.equal(logos.length,await cards.count())
    assert.ok(logos.every(width=>width>0))
    await page.getByRole('button',{name:'Connected',exact:true}).click()
    assert.deepEqual(await page.locator('.appGroup h2').allTextContents(),['Google','Messaging'])
    await page.getByRole('button',{name:'Available',exact:true}).click()
    assert.deepEqual(await page.locator('.appGroup h2').allTextContents(),['Google'])
    await page.getByRole('button',{name:'All apps',exact:true}).click()
    const search=page.getByRole('searchbox',{name:'Search apps'})
    await search.fill('point of sale')
    assert.deepEqual(await page.locator('.appGroup h2').allTextContents(),['Future integrations'])
    assert.deepEqual(await future.locator('h3').allTextContents(),['Toast'])
    await search.fill('google docs')
    await google.getByRole('button',{name:/Google Drive/}).waitFor()
    await search.fill('')
    await google.getByRole('button',{name:/Google Calendar/}).click()
    const dialog=page.getByRole('dialog')
    await dialog.getByRole('button',{name:'Choose calendar'}).click()
    await dialog.getByRole('combobox',{name:'Calendar',exact:true}).selectOption(calendar.id)
    await dialog.getByRole('button',{name:'Authorize and sync'}).click()
    await dialog.getByText(calendar.title,{exact:true}).waitFor()
    await dialog.getByText('Last successful sync',{exact:true}).waitFor()
    assert.deepEqual(requests,['choices','select'])
    assert.deepEqual(errors,[])
    await page.close()
  }
  console.log('PASS desktop and mobile connector availability, roadmap, logos, search, filters, and Calendar selection.')
} finally {
  await browser.close()
}
