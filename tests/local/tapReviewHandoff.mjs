import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { once } from 'node:events'
import { createRequire, registerHooks } from 'node:module'
import { test } from 'node:test'

test('Tap offers the same optional Google handoff for all ratings at the linked location', async () => {
  const placard = '1b335d6f-11f4-4bd1-ac7b-c6e955ca218c'
  const encounter = 'f90022a8-91c5-4ed8-b348-c8755d03529c'
  const workspace = '48c02fd6-8c56-4275-91cf-d51d4102be57'
  const location = '5e5b053f-3cba-4085-8280-d98b044fe671'
  const comment = 'My order was <large> & fresh.\nSecond line.'
  let saved
  let linkState = 'connected'
  let encounterStatus = 'received'
  let lastReceipt
  const ratings = []
  const requested = []
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost')
    requested.push(url.pathname)
    response.setHeader('Content-Type', 'application/json')
    const json = (value) => response.end(JSON.stringify(value))
    switch (url.pathname) {
      case '/rest/v1/rpc/tap_submit': {
        const buffers = []
        for await (const chunk of request) buffers.push(chunk)
        const body = JSON.parse(Buffer.concat(buffers).toString())
        assert.equal(body.p_encounter, encounter)
        assert.equal(body.p_placard, placard)
        ratings.push(body.p_rating)
        saved ??= { isTest: false, rating: body.p_rating, comment: body.p_comment }
        return json('received')
      }
      case '/rest/v1/rpc/tap_resume':
        return json([{ status: encounterStatus, business: 'Fixture location', is_test: saved?.isTest ?? false }])
      case '/rest/v1/tap_feedback':
        assert.equal(url.searchParams.get('id'), 'eq.' + encounter)
        assert.equal(url.searchParams.get('placard_id'), 'eq.' + placard)
        assert.equal(url.searchParams.get('is_test'), 'eq.false')
        assert.equal(url.searchParams.get('restaurants.active'), 'eq.true')
        assert.doesNotMatch(url.searchParams.get('select') ?? '', /sentiment/)
        return json(!saved || saved.isTest ? [] : [{
          rating: saved.rating,
          location_id: location,
          restaurants: { workspace_id: workspace },
          ...(url.searchParams.get('select')?.endsWith(',comment') ? { comment: saved.comment } : {}),
        }])
      case '/rest/v1/google_business_locations':
        assert.equal(url.searchParams.get('workspace_id'), 'eq.' + workspace)
        assert.equal(url.searchParams.get('restaurant_id'), 'eq.' + location)
        assert.equal(url.searchParams.get('is_active'), 'eq.true')
        assert.equal(url.searchParams.get('google_business_connections.status'), 'eq.active')
        if (linkState === 'error') {
          response.statusCode = 403
          return json({ message: 'Fixture connection unavailable' })
        }
        return json(linkState === 'connected' ? [{ place_id: 'ChIJ_Replova-fixture' }] : [])
      default:
        response.statusCode = 404
        return json({ message: 'Unexpected test route' })
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:' + address.port,
    SUPABASE_SERVICE_ROLE_KEY: 'test-only',
    GOOGLE_BUSINESS_WORKSPACE_INTEGRATION_ENABLED: 'true',
    GOOGLE_BUSINESS_API_ACCESS_CONFIRMED: 'true',
    GOOGLE_CLIENT_ID: 'fixture',
    GOOGLE_CLIENT_SECRET: 'fixture',
    GOOGLE_BUSINESS_TOKEN_ENCRYPTION_KEY: 'fixture',
  })
  const require = createRequire(import.meta.url)
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      const target = specifier === 'server-only'
        ? require.resolve('next/dist/compiled/server-only/empty.js')
        : specifier
      return nextResolve(target, context)
    },
  })
  try {
    const { GET, POST } = await import('../../app/t/[placard]/route.ts')
    const url = 'https://fixture.invalid/t/' + placard + '?visit=' + encounter
    const context = { params: Promise.resolve({ placard }) }
    const post = (rating, text = comment) => POST(new Request(url, {
      method: 'POST',
      body: new URLSearchParams({ encounter, rating: String(rating), comment: text }),
    }), context)
    const destination = 'https://search.google.com/local/writereview?placeid=ChIJ_Replova-fixture'
    for (const rating of [1, 2, 3, 4, 5]) {
      saved = undefined
      const receipt = await post(rating)
      assert.equal(receipt.status, 200)
      assert.equal(receipt.headers.get('referrer-policy'), 'no-referrer')
      assert.equal(receipt.headers.get('cache-control'), 'private, no-store')
      const html = await receipt.text()
      lastReceipt = { headers: Object.fromEntries(receipt.headers), body: html }
      assert.match(lastReceipt.headers['content-security-policy'], /script-src 'sha256-[A-Za-z0-9+/=]+'/)
      assert.ok(html.includes('href="' + destination + '"'))
      assert.equal(html.includes('Need help with this visit?'), rating <= 3)
      assert.match(html, /readonly rows="3"[^>]*>\nMy order was &lt;large&gt; &amp; fresh\.\nSecond line\.<\/textarea>/)
      assert.equal([...html.matchAll(/<script\b/g)].length, 1)
    }
    assert.deepEqual(ratings, [1, 2, 3, 4, 5])
    const refreshed = await (await GET(new Request(url), context)).text()
    assert.ok(refreshed.includes(destination))
    assert.doesNotMatch(refreshed, /Second line|<textarea|<script\b/)
    const replay = await (await post(5, 'Different comment')).text()
    assert.ok(replay.includes(destination))
    assert.doesNotMatch(replay, /Second line|Different comment|<textarea/)
    saved = { isTest: true, comment }
    assert.doesNotMatch(await (await post(5)).text(), /Write a Google review|<textarea/)
    saved = undefined
    for (const state of ['missing', 'error']) {
      linkState = state
      const receipt = await post(5)
      assert.equal(receipt.status, 200)
      assert.doesNotMatch(await receipt.text(), /Write a Google review|<textarea/)
    }
    process.env.GOOGLE_BUSINESS_WORKSPACE_INTEGRATION_ENABLED = 'false'
    requested.length = 0
    assert.doesNotMatch(await (await post(5)).text(), /Write a Google review|<textarea/)
    assert.deepEqual(requested, ['/rest/v1/rpc/tap_submit', '/rest/v1/tap_feedback'])
    encounterStatus = 'open'
    const form = await (await GET(new Request(url), context)).text()
    assert.match(form, /<form method="post"/)
    assert.doesNotMatch(form, /<script\b|Write a Google review/)
    await verifyReceiptInBrowser(lastReceipt, comment, destination)
  } finally {
    hook.deregister()
    server.close()
    await once(server, 'close')
  }
})

async function verifyReceiptInBrowser(receipt, comment, destination) {
  const origin = 'http://127.0.0.1:4873'
  const browser = await chromium.launch()
  try {
    for (const viewport of [{ width: 1280, height: 850 }, { width: 320, height: 700 }]) {
      const mobile = viewport.width === 320
      const context = await browser.newContext({ viewport, reducedMotion: mobile ? 'reduce' : 'no-preference' })
      try {
        await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })
        await context.route(origin + '/**', async route => {
          const path = new URL(route.request().url()).pathname
          if (path === '/receipt') return route.fulfill(receipt)
          if (path === '/tap-form.css') {
            return route.fulfill({ body: await readFile('public' + path), contentType: 'text/css' })
          }
          return route.fulfill({ status: 404 })
        })
        await context.route(destination, route => route.fulfill({ body: 'Google destination fixture' }))
        const page = await context.newPage()
        await page.goto(origin + '/receipt')
        const button = page.getByRole('button', { name: 'Copy comment' })
        await button.click()
        const clipboard = await page.evaluate(() => navigator.clipboard.readText())
        assert.equal(clipboard.replaceAll('\r\n', '\n'), comment)
        await page.getByRole('button', { name: 'Copied', exact: true }).waitFor()
        const link = page.getByRole('link', { name: 'Write a Google review' })
        assert.ok(await link.isVisible())
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        if (mobile) assert.equal(await page.locator('.receiptCheck').evaluate(
          element => getComputedStyle(element).animationName,
        ), 'none')
        const [popup] = await Promise.all([page.waitForEvent('popup'), link.click()])
        assert.equal(popup.url(), destination)

        await page.evaluate(() => {
          navigator.clipboard.writeText = async () => { throw Error('Clipboard denied') }
        })
        await page.getByRole('button', { name: 'Copied', exact: true }).click()
        assert.match(await page.getByRole('status').textContent(), /copy the selected text/)
        assert.equal(await page.locator('#review-comment').evaluate(
          field => field.value.slice(field.selectionStart, field.selectionEnd),
        ), comment)
      } finally {
        await context.close()
      }
    }
  } finally {
    await browser.close()
  }
}
