import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { chromium } from 'playwright-core'

const site = new URL(process.env.AUTH_TEST_ORIGIN || 'http://127.0.0.1:3000')
  .origin
const output = process.env.AUTH_SCREENSHOT_DIR
if (output) await mkdir(output, { recursive: true })
const browser = await chromium.launch()
const layouts = [
  ['desktop', 1440, 900, 1],
  ['portrait', 390, 844, 1],
  ['landscape', 844, 390, 1],
  ['double zoom equivalent', 720, 450, 2],
  ['keyboard viewport', 390, 385, 1],
]
async function checkCard(page) {
  await page.evaluate(() => document.fonts.ready)
  const bounds = await page
    .locator('section[aria-labelledby="account-title"]')
    .evaluate((card) => {
      const r = card.getBoundingClientRect()
      return {
        x: Math.abs(r.x + r.width / 2 - innerWidth / 2),
        y: Math.abs(r.y + scrollY + r.height / 2 - innerHeight / 2),
        fits: r.height + 32 <= innerHeight,
        overflow: document.documentElement.scrollWidth - innerWidth,
      }
    })
  assert.ok(bounds.overflow <= 0 && bounds.x <= 8, JSON.stringify(bounds))
  if (bounds.fits) assert.ok(bounds.y <= 8, JSON.stringify(bounds))
  for (const item of [
    page.locator('h1'),
    page.locator('form button:not([type=button])'),
  ]) {
    if (!(await item.count())) continue
    await item.scrollIntoViewIfNeeded()
    assert.ok(
      await item.evaluate((el) => {
        const r = el.getBoundingClientRect()
        return r.top >= -1 && r.bottom <= innerHeight + 1
      }),
    )
  }
}
try {
  for (const [name, width, height, deviceScaleFactor] of layouts) {
    const ctx = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor,
    })
    const p = await ctx.newPage()
    // The layout regression must never send real emails or create accounts.
    let submissions = 0
    await p.route('**/api/auth/**', async (route) => {
      if (route.request().method() === 'POST') submissions++
      await route.fulfill({ json: { authenticated: false, sent: true } })
    })
    const field = (label) => p.getByLabel(label, { exact: true })
    const button = (label) =>
      p.getByRole('button', { name: label, exact: true })
    const signup = button('Create account')
    await p.goto(site + '/signin')
    assert.equal(await p.locator('input[type=password]').count(), 1)
    assert.equal(await p.locator('form button:not([type=button])').count(), 1)
    await checkCard(p)
    if (output && ['desktop', 'portrait'].includes(name))
      await p.screenshot({ path: path.join(output, name + '-signin.png') })
    await p.getByRole('link', { name: 'Forgot password?' }).click()
    await p.getByRole('link', { name: 'Sign in by email instead' }).click()
    await p.waitForURL('**/signin/email-link')
    await p.reload()
    assert.match(await p.title(), /sign in by email/i)
    await p.goBack()
    await p.getByRole('heading', { name: 'Forgot password?' }).waitFor()
    await p.goto(site + '/onboard')
    await checkCard(p)
    if (output && ['desktop', 'portrait'].includes(name))
      await p.screenshot({ path: path.join(output, name + '-signup.png') })
    await field('Email address').fill('qa@example.test')
    const secret = 'several ivory lanterns on porches'
    const password = field('Password'),
      confirm = field('Confirm password')
    await password.fill(secret)
    assert.ok(await signup.isDisabled())
    await confirm.fill('different')
    await p.getByText('Passwords don’t match', { exact: true }).waitFor()
    await checkCard(p)
    await confirm.press('Enter')
    assert.equal(submissions, 0)
    await confirm.fill(secret)
    assert.ok(await signup.isEnabled())
    await password.fill(secret + '!')
    assert.ok(await signup.isDisabled())
    await p.getByText('Passwords don’t match', { exact: true }).waitFor()
    await password.fill(secret)
    await password.evaluate((el) => el.setSelectionRange(3, 6))
    await button('Show password').focus()
    await button('Show password').press('Space')
    await p.waitForFunction(
      () =>
        document.querySelector('#new-password').type === 'text' &&
        document.querySelector('#new-password').selectionStart === 3,
    )
    assert.equal(await confirm.getAttribute('type'), 'password')
    await button('Hide password').click()
    assert.equal(await password.inputValue(), secret)
    assert.equal(await password.getAttribute('autocomplete'), 'new-password')
    assert.equal(await confirm.getAttribute('autocomplete'), 'new-password')
    await confirm.fill('')
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], {
      origin: site,
    })
    await p.evaluate((text) => navigator.clipboard.writeText(text), secret)
    await confirm.focus()
    await confirm.press('Control+v')
    assert.equal(await confirm.inputValue(), secret)
    // Password managers can replace an entire value with one input event.
    await confirm.fill('')
    await confirm.evaluate((el, value) => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      ).set.call(el, value)
      el.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          inputType: 'insertReplacementText',
        }),
      )
    }, secret)
    assert.ok(await signup.isEnabled())
    if (name === 'desktop') await signup.dblclick()
    else await confirm.press('Enter')
    await p.getByRole('heading', { name: 'Verify your email' }).waitFor()
    assert.equal(submissions, 1)
    await p.reload()
    await checkCard(p)
    assert.equal(submissions, 1)
    console.log('PASS', name)
    await ctx.close()
  }
} finally {
  await browser.close()
}
