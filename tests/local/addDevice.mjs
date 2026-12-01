import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { chromium, devices } from 'playwright-core'
import jsQR from 'jsqr'

const directory = '/dashboard/devices'
const setupDialog = page => page.getByRole('dialog', { name: /device|where will it go|continue on your phone|write the feedback link|tap the physical/i })
async function waitStep(page, name) {
  try {
    await setupDialog(page).getByRole('heading', { name, exact: true }).waitFor({ timeout: 30000 })
  } catch (error) {
    console.error('Expected setup step:', name, '| actual:', (await page.locator('dialog').allTextContents()).join(' ').slice(0,500))
    throw error
  }
}
async function click(page, name) {
  try {
    await setupDialog(page).getByRole('button', { name, exact: true }).click()
  } catch (error) {
    console.error('Expected setup control:', name, '| actual:', (await page.locator('dialog').allTextContents()).join(' ').slice(0,500))
    throw error
  }
}
const digest = value => createHash('sha256').update(value).digest('hex')
const output = 'tmp/add-device-browser'

export async function checkAddDevice({ origin, session, secondSession, client }) {
  const browser = await chromium.launch(process.env.PILOT_CHROME ? { executablePath: process.env.PILOT_CHROME } : {})
  const login = (ctx, identity) => ctx.addCookies([{
    name: 'sb-127-auth-token', value: 'base64-' + Buffer.from(JSON.stringify(identity)).toString('base64url'), url: origin,
  }])
  const navigate = (page, path) => page.goto(origin + path, { waitUntil: 'domcontentloaded', timeout: 60000 })
  const { rows: [owner] } = await client.query('select a.id account,w.id workspace from accounts a join business_workspaces w on w.account_id=a.id where a.auth_user_id=$1', [session.user.id])
  const { rows: [other] } = await client.query('select a.id account,w.id workspace from accounts a join business_workspaces w on w.account_id=a.id where a.auth_user_id=$1', [secondSession.user.id])
  await client.query('update accounts set terms_accepted_at=now() where id in ($1,$2)', [owner.account, other.account])
  const { rows: [loc] } = await client.query("insert into restaurants(workspace_id,owner_email,name,active) values($1,$2,'Studio',true) returning id", [owner.workspace,session.user.email])
  const { rows: [legacy] } = await client.query("select tap_assign_device($1,null,'Legacy placard','Tap','Lobby','UTC') id", [loc.id])
  const code = 'BA52-99A1-47BA-4444-ABCD'
  const { rows: [unit] } = await client.query("insert into tap_device_setups(product,claim_digest) values('Tap',$1) returning id", [digest(code.replaceAll('-', ''))])
  await mkdir(output, { recursive: true })
  try {
    const desktop = await browser.newContext({ viewport: { width:1440,height:810 }, reducedMotion:'reduce' })
    await login(desktop, session)
    const pc = await desktop.newPage()
    pc.on('pageerror', error => console.error('Desktop browser', error.message))
    await navigate(pc, directory)
    await pc.getByRole('button', { name:'Add device', exact:true }).click()
    await waitStep(pc, 'Add a device')
    await pc.waitForFunction(() => !document.querySelector('dialog button[type=submit],dialog form button')?.disabled)
    await pc.screenshot({ path: output + '/desktop-entry.png' })
    await setupDialog(pc).getByLabel('Setup code').fill(code)
    await click(pc, 'Find device')
    await waitStep(pc, 'Where will it go?')
    assert.equal(await setupDialog(pc).getByLabel('Location', { exact:true }).inputValue(), loc.id)
    await setupDialog(pc).getByLabel('Placement name').fill('Pickup counter')
    await click(pc, 'Continue')
    await waitStep(pc, 'Continue on your phone')
    const handoff = setupDialog(pc).getByLabel('Private setup link')
    const expired = await handoff.inputValue()
    const pixels = await setupDialog(pc).getByRole('img', { name:/Scan this QR code/ }).evaluate(async image => {
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d')
      context.drawImage(image,0,0)
      return { width:canvas.width, height:canvas.height, data:Array.from(context.getImageData(0,0,canvas.width,canvas.height).data) }
    })
    assert.equal(jsQR(Uint8ClampedArray.from(pixels.data),pixels.width,pixels.height)?.data,expired)
    await pc.screenshot({ path: output + '/desktop-handoff.png' })
    await client.query("update tap_device_setups set handoff_expires=now()-interval '1 second' where id=$1", [unit.id])
    const phone = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType:'chromium' })
    await login(phone, session)
    const mobile = await phone.newPage()
    mobile.on('pageerror', error => console.error('Mobile browser', error.message))
    await mobile.goto(expired, { waitUntil:'domcontentloaded' })
    await setupDialog(mobile).getByRole('alert').filter({hasText:/expired/}).waitFor()
    await click(pc, 'Get a fresh link')
    await pc.waitForFunction(previous => document.querySelector('input[aria-label="Private setup link"]')?.value !== previous, expired)
    const current = await handoff.inputValue()

    const outsider = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType:'chromium' })
    await login(outsider, secondSession)
    const outside = await outsider.newPage()
    await outside.goto(current, { waitUntil:'domcontentloaded' })
    await setupDialog(outside).getByRole('alert').filter({hasText:/different workspace/}).waitFor()
    await outside.keyboard.press('Escape')
    await outside.getByRole('button',{ name:'Add device', exact:true }).click()
    await setupDialog(outside).getByLabel('Setup code').fill(code)
    await click(outside, 'Find device')
    await setupDialog(outside).getByRole('alert').filter({hasText:/couldn’t find/i}).waitFor()

    // Visit the fresh link signed out, then resume using the exact return path
    // from the real sign-in route after installing the fixture Supabase session.
    const signInPhone = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType:'chromium' })
    const signing = await signInPhone.newPage()
    await signing.goto(current, { waitUntil:'domcontentloaded' })
    await signing.waitForURL(url => url.pathname === '/signin')
    const next = new URL(signing.url()).searchParams.get('next')
    assert.equal(next, directory + '?setup=transfer')
    await login(signInPhone, session)
    await navigate(signing, next)
    await waitStep(signing, 'Test your device')
    await mobile.goto(current, { waitUntil:'domcontentloaded' })
    await setupDialog(mobile).getByRole('alert').filter({hasText:/already used/}).waitFor()

    await click(signing, 'Start tap test')
    await waitStep(signing, 'Tap the physical device now')
    await navigate(signing, '/device-setup/confirm?result=matched')
    assert.equal(await signing.getByRole('button',{name:'Confirm this device'}).count(),0)
    await navigate(signing, '/t/' + legacy.id)
    await signing.getByRole('heading',{name:'That’s a different device'}).waitFor()
    await client.query("update tap_device_setups set test_expires=now()-interval '1 second' where id=$1", [unit.id])
    await navigate(signing, '/t/' + unit.id)
    await signing.getByRole('heading',{name:'Start a new tap test'}).waitFor()
    await signing.getByRole('link',{name:'Back to device setup'}).click()
    await waitStep(signing, 'Test your device')
    await click(signing, 'Start tap test')
    await waitStep(signing, 'Tap the physical device now')
    const tap = await signInPhone.newPage()
    await navigate(tap, '/t/' + unit.id)
    await tap.getByRole('heading',{name:'Did this tap open the right placement?'}).waitFor()
    await tap.getByText('Pickup counter', {exact:true}).waitFor()
    await tap.getByText(/Pilot Studio/).waitFor()
    await tap.screenshot({path:output + '/mobile-confirm.png'})
    assert.equal(await countRegistry(client, unit.id), 0)
    await tap.getByRole('button',{name:'Confirm this device'}).click()
    await waitStep(tap, 'Device added')
    await waitStep(pc, 'Device added')
    assert.equal(await countRegistry(client, unit.id), 1)
    assert.equal(await countResponses(client, unit.id), 0)
    await click(pc, 'View device')
    await pc.waitForURL(url => url.searchParams.get('source') === unit.id)
    const row = pc.getByRole('row').filter({hasText:'Pickup counter'})
    await row.waitFor()
    assert.equal(await row.count(),1)
    assert.deepEqual((await row.getByRole('cell').allTextContents()).slice(0,2), ['0','—'])
    await pc.getByRole('button',{name:'Add device',exact:true}).click()
    await waitStep(pc,'Add a device')
    await setupDialog(pc).getByLabel('Setup code').fill(code)
    await click(pc,'Find device')
    await waitStep(pc,'Device added')
    assert.equal(await countRegistry(client, unit.id), 1)

    const visitor = await browser.newContext()
    const customer = await visitor.newPage()
    await navigate(customer, '/t/' + unit.id)
    await customer.getByText('No sign-in required.').waitFor()
    const encounter = await customer.locator('input[name=encounter]').inputValue()
    await customer.getByRole('radio', { name:'5' }).check()
    await customer.getByLabel('Comment (optional)').fill('Quick and friendly service.')
    await customer.getByRole('button', { name:'Send feedback' }).click()
    await customer.getByText('Your feedback was received.').waitFor()
    const repeated = await visitor.request.post(origin + '/t/' + unit.id + '?visit=' + encounter, {
      form: { encounter, rating: '5', comment: 'Quick and friendly service.' },
    })
    assert.equal(repeated.status(),200)
    assert.equal(await countResponses(client, unit.id),1)
    const { rows: [attribution] } = await client.query('select p.name,f.location_id from tap_feedback f join tap_placements p on p.id=f.placement_id where f.placard_id=$1',[unit.id])
    assert.deepEqual(attribution,{name:'Pickup counter',location_id:loc.id})

    await checkBlankDevice({browser,client,secondSession,login,navigate,workspace:other.workspace})
    console.log('PASS Add device: packaged and blank, single directory entry and zero feedback, handoff sign-in/expiry/single use, wrong tenant and wrong tap, first location, NFC fallback and customer attribution')
  } finally { await browser.close() }
}

async function countRegistry(client, id) {
  return (await client.query('select count(*)::int n from tap_placards where id=$1',[id])).rows[0].n
}
async function countResponses(client, id) {
  return (await client.query('select count(*)::int n from tap_feedback where placard_id=$1',[id])).rows[0].n
}

async function checkBlankDevice({ browser, client, secondSession, login, navigate, workspace }) {
  const android = await browser.newContext({ ...devices['Pixel 7'], defaultBrowserType: 'chromium' })
  await android.addInitScript(() => {
    globalThis.NDEFReader = class {
      async write(message, options) {
        globalThis.attemptedNfcWrite = { message, overwrite: options.overwrite }
        throw new DOMException('Fixture permission denied', 'NotAllowedError')
      }
    }
  })
  await login(android, secondSession)
  const page = await android.newPage()
  await navigate(page, directory)
  await page.getByRole('button', { name:'Add device', exact:true }).click()
  await setupDialog(page).getByRole('button', { name:/Set up a blank NFC tag/ }).click()
  await setupDialog(page).getByLabel('Location name').fill('Second Studio')
  await click(page,'Create location')
  const location = setupDialog(page).getByLabel('Location',{exact:true})
  const loc = await location.inputValue()
  assert.ok(loc)
  await setupDialog(page).getByLabel('Dot sticker').check()
  await setupDialog(page).getByLabel('Placement name').fill('Front desk')
  await click(page,'Continue')
  await waitStep(page,'Write the feedback link')
  const publicUrl = await setupDialog(page).getByLabel('Public feedback link').inputValue()
  const id = new URL(publicUrl).pathname.split('/').at(-1)
  assert.equal(await countRegistry(client,id),0)
  await click(page,'Write to blank tag')
  await setupDialog(page).getByRole('alert').filter({hasText:/NFC permission was declined/}).waitFor()
  assert.deepEqual(await page.evaluate(() => globalThis.attemptedNfcWrite),{
    message:{records:[{recordType:'url',data:publicUrl}]},overwrite:false,
  })
  await setupDialog(page).getByRole('link',{name:/Get NFC Tools for Android/}).waitFor()
  await click(page,'Save and close')
  const ios = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType:'chromium' })
  await login(ios,secondSession)
  const iphone = await ios.newPage()
  await navigate(iphone,directory)
  await iphone.getByRole('button',{name:'Add device',exact:true}).click()
  await setupDialog(iphone).getByRole('button',{name:/Front desk/}).click()
  await waitStep(iphone,'Write the feedback link')
  assert.equal(await setupDialog(iphone).getByRole('button',{name:'This browser'}).count(),0)
  await setupDialog(iphone).getByRole('link',{name:/Get NFC Tools for iPhone/}).waitFor()
  assert.equal(await setupDialog(iphone).getByLabel('Public feedback link').inputValue(),publicUrl)
  const bounds = await setupDialog(iphone).boundingBox()
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 390)
  await iphone.screenshot({path:output + '/mobile-write.png'})
  await click(iphone,'I wrote the link')
  await waitStep(iphone,'Test your device')
  assert.equal(await countRegistry(client,id),0)
  const retry = await client.query("select tap_device_save($1,array[$1]::uuid[],$2,$3,null,'Tap','Other placement') id",[workspace,loc,id])
  assert.equal(retry.rows[0].id,id)
  await click(iphone,'Start tap test')
  await waitStep(iphone,'Tap the physical device now')
  await iphone.goto(publicUrl,{waitUntil:'domcontentloaded'})
  await iphone.getByRole('button',{name:'Confirm this device'}).click()
  await waitStep(iphone,'Device added')
  assert.equal(await countRegistry(client,id),1)
  assert.equal(await countResponses(client,id),0)
  const { rows: [registered] } = await client.query('select location_id,product_type,placement from tap_placards where id=$1',[id])
  assert.deepEqual(registered,{location_id:loc,product_type:'Dot',placement:'Front desk'})
  const secondCode = '3311-0BCD-3933-5933-3999'
  await client.query("insert into tap_device_setups(product,claim_digest) values('Dot',$1)",[digest(secondCode.replaceAll('-',''))])
  await navigate(iphone,'/device-setup#claim='+secondCode)
  await waitStep(iphone,'Where will it go?')
  await setupDialog(iphone).getByText('Recognized from the setup card').waitFor()
  await setupDialog(iphone).getByText('Dot sticker',{exact:true}).waitFor()
  assert.equal(await setupDialog(iphone).getByLabel('Location',{exact:true}).inputValue(),loc)
  await client.query('delete from tap_device_claim_limits where account_id=(select id from accounts where auth_user_id=$1)', [secondSession.user.id])
  const claim = () => client.query(`select (select id from tap_device_lookup(a.id,array[$1]::uuid[],$2)) from accounts a
    where a.auth_user_id=$3`,[workspace,digest(secondCode.replaceAll('-','')),secondSession.user.id])
  for (let attempt=0; attempt<10; attempt++) assert.ok((await claim()).rows[0].id)
  assert.equal((await claim()).rows[0].id,null)
  const permissions = await client.query(`select
    has_table_privilege('authenticated','tap_device_setups','select') as can_read,
    has_function_privilege('anon','tap_device_confirm(uuid,uuid,text)','execute') as can_confirm`)
  assert.deepEqual(permissions.rows[0],{can_read:false,can_confirm:false})
}
