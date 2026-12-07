import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright-core'

const ref = 'yhoblsunpmheyoqtdlvu'
const origin = 'https://replova-netlify-staging.netlify.app'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
assert.equal(process.env.STAGING_INTEGRATION_TESTS, '1')
assert.equal(process.env.STAGING_EXPECTED_SUPABASE_PROJECT_NAME, 'replova-staging')
assert.equal(process.env.STAGING_EXPECTED_SUPABASE_PROJECT_REF, ref)
assert.equal(new URL(url).origin, 'https://' + ref + '.supabase.co')

const auth = { persistSession: false, autoRefreshToken: false }
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth })
const browser = await chromium.launch()
const actors = []
async function makeOwner() {
  const email = 'replova-context-smoke-' + randomUUID() + '@example.invalid'
  const password = randomBytes(24).toString('base64url') + 'Z1!'
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  assert.ok(created.data.user, created.error?.message)
  const actor = { id: created.data.user.id }
  actors.push(actor)
  const account = await admin.from('accounts').insert({ owner_email: email, auth_user_id: actor.id,
    plan: 'growth', terms_accepted_at: new Date().toISOString() }).select('id').single().throwOnError()
  actor.account = account.data.id
  const workspace = await admin.from('business_workspaces').insert({ account_id: actor.account, name: 'Synthetic connector smoke' })
    .select('id').single().throwOnError()
  const client = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth })
  const browserContext = await browser.newContext()
  const page = await browserContext.newPage()
  const navigations = []
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations.push(frame.url()) })
  await page.goto(origin + '/dashboard/connections', { waitUntil: 'domcontentloaded' })
  const login = new URL(page.url())
  assert.equal(login.origin, origin)
  assert.equal(login.pathname, '/signin')
  assert.equal(login.searchParams.get('next'), '/dashboard/connections')
  const form = page.locator('form[data-flow="signin"]')
  await form.locator('#work-email').fill(email)
  await form.locator('#password').fill(password)
  const response = page.waitForResponse(r => r.url() === origin + '/api/auth/password/login')
  await form.locator('button[type="submit"]').click()
  assert.equal((await response).status(), 200)
  await page.waitForURL(url => url.origin === origin && url.pathname === '/dashboard/connections')
  assert.ok(navigations.every(url => new URL(url).origin === origin))
  const apiSession = await client.auth.signInWithPassword({ email, password })
  assert.ok(apiSession.data.session, apiSession.error?.message)
  return { browserContext, page, workspace: workspace.data.id, client, id: actor.id }
}

try {
  const owner = await makeOwner()
  const other = await makeOwner()
  const inserted = await admin.from('context_sources').insert({
    workspace_id: owner.workspace, provider: 'gmail', account_subject: 'synthetic-owner',
    external_id: 'synthetic-message', title: 'Synthetic delivery memo', origin: 'inbox@example.invalid',
    sender: 'supplier@example.invalid', body: 'Synthetic fixture only.', revision: 'snapshot',
    digest: 'a'.repeat(64), synced_at: new Date().toISOString(), status: 'ready',
  }).select('id').single().throwOnError()
  const direct = await owner.client.from('context_sources').select('body').eq('id', inserted.data.id)
  assert.ok(direct.error, 'Authenticated API role cannot read imported body directly')
  const callback = await owner.browserContext.request.get(origin + '/api/dashboard/connections/drive/callback?state=invalid-staging-probe&error=access_denied', { maxRedirects: 0 })
  assert.equal(callback.status(), 303)
  assert.equal(callback.headers().location, origin + '/dashboard/connections?drive=error')
  if (process.argv.includes('--drive-configured')) {
    await owner.page.getByRole('button', { name: /Google Drive/ }).first().click()
    await owner.page.getByRole('button', { name: 'Connect Google Drive', exact: true }).waitFor()
    const authentication = await owner.browserContext.request.post(origin + '/api/dashboard/connections/context', {
      headers: { origin }, data: { workspace: owner.workspace, action: 'connect' },
    })
    assert.equal(authentication.status(), 200, 'Staging Drive OAuth must be configured')
    const authorization = new URL((await authentication.json()).url)
    assert.equal(authorization.origin, 'https://accounts.google.com')
    assert.equal(authorization.searchParams.get('redirect_uri'), origin + '/api/dashboard/connections/drive/callback')
    assert.equal(authorization.searchParams.get('code_challenge_method'), 'S256')
    const state = authorization.searchParams.get('state') || ''
    assert.ok(/^[\w-]{43}$/.test(state), 'Drive authorization returns an opaque state')
    assert.ok(authorization.searchParams.get('scope')?.split(' ').includes('https://www.googleapis.com/auth/drive.file'))
    const google = await fetch(authorization, { redirect: 'manual', signal: AbortSignal.timeout(15000) })
    const googleTarget = new URL(google.headers.get('location') || authorization.href, authorization)
    assert.ok(google.status < 400 && googleTarget.origin === authorization.origin &&
      !googleTarget.pathname.includes('/error'), 'Google rejected the OAuth authorization request')
    await google.body?.cancel()

    const cancel = origin + '/api/dashboard/connections/drive/callback?' +
      new URLSearchParams({ state, error: 'access_denied' })
    const assertCallback = async (context, outcome) => {
      const result = await context.request.get(cancel, { maxRedirects: 0 })
      assert.equal(result.status(), 303)
      assert.equal(result.headers().location, origin + '/dashboard/connections?drive=' + outcome)
    }
    await assertCallback(other.browserContext, 'error')
    await assertCallback(owner.browserContext, 'cancelled')
    await assertCallback(owner.browserContext, 'error')
    const drive = await admin.from('context_drive_connections').select('id')
      .eq('workspace_id', owner.workspace).maybeSingle().throwOnError()
    assert.equal(drive.data, null)
    console.log('PASS configured Drive authorization entry point, callback cancellation, workspace binding and replay rejection.')
  }
  if (process.argv.includes('--slack-configured')) {
    const location = await admin.rpc('dashboard_add_location', {
      p_workspace: owner.workspace, p_user: owner.id, p_name: 'Synthetic Slack smoke',
      p_zone: 'America/Los_Angeles', p_limit: 5, p_active: true,
    }).throwOnError()
    assert.ok(location.data)
    await owner.page.goto(origin + '/dashboard/connections', { waitUntil: 'domcontentloaded' })
    await owner.page.getByRole('button', { name: /Slack/ }).first().click()
    await owner.page.getByRole('button', { name: 'Review permissions', exact: true }).waitFor()
    const started = await owner.browserContext.request.post(origin + '/api/dashboard/workspace', {
      headers: { origin }, data: { workspace: owner.workspace, action: 'connect', location: location.data, fields: { app: 'Slack' } },
    })
    assert.equal(started.status(), 200, 'Slack OAuth must be configured on staging')
    const auth = new URL((await started.json()).url)
    assert.equal(auth.origin, 'https://slack.com')
    assert.equal(auth.pathname, '/oauth/v2/authorize')
    assert.equal(auth.searchParams.get('redirect_uri'), origin + '/api/dashboard/connections/slack')
    assert.match(auth.searchParams.get('team') || '', /^T[A-Z0-9]+$/)
    assert.deepEqual(auth.searchParams.get('scope')?.split(',').sort(),
      ['channels:history', 'chat:write', 'groups:history', 'incoming-webhook'])
    const state = auth.searchParams.get('state') || ''
    assert.match(state, /^[A-Za-z0-9_-]{43}$/)
    const entry = await fetch(auth, { redirect: 'manual', signal: AbortSignal.timeout(15000) })
    assert.ok(entry.status < 400)
    await entry.body?.cancel()
    const canceled = origin + '/api/dashboard/connections/slack?' + new URLSearchParams({ state, error: 'access_denied' })
    for (const [context, outcome] of [[other.browserContext, 'error'], [owner.browserContext, 'canceled'], [owner.browserContext, 'error']]) {
      const response = await context.request.get(canceled, { maxRedirects: 0 })
      assert.equal(response.status(), 303)
      assert.equal(response.headers().location, origin + '/dashboard/connections?connection=' + outcome)
    }
    const grant = await admin.from('dashboard_slack_sources').select('version')
      .eq('workspace_id', owner.workspace).maybeSingle().throwOnError()
    assert.equal(grant.data, null)
    console.log('PASS configured Slack entry point, stable redirect, exact scopes, cross-workspace rejection and cancellation replay.')
  }
  const recovery = await fetch(origin + '/auth/callback?type=recovery', { redirect: 'manual' })
  assert.ok([302, 303, 307, 308].includes(recovery.status))
  assert.equal(new URL(recovery.headers.get('location'), origin).origin, origin)
  const page = owner.page
  await page.goto(origin + '/dashboard/connections', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: /Gmail/ }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Synthetic delivery memo', { exact: true }).waitFor()
  const foreign = await other.browserContext.request.get(origin + '/api/dashboard/connections/context?' +
    new URLSearchParams({ workspace: owner.workspace, source: inserted.data.id, revision: 'a'.repeat(64) }))
  assert.equal(foreign.status(), 409)
  await dialog.getByRole('button', { name: 'Remove', exact: true }).click()
  await dialog.getByText('No messages shared yet.', { exact: true }).waitFor()
  const removed = await admin.from('context_sources').select('id').eq('id', inserted.data.id).maybeSingle().throwOnError()
  assert.equal(removed.data, null)
  console.log('PASS Netlify password sign-in and auth redirects, deployed Drive callback, source isolation and removal.')
} finally {
  await browser.close()
  for (const actor of actors) {
    if (actor.account)
      await admin.from('accounts').delete().eq('id', actor.account).throwOnError()
    const deleted = await admin.auth.admin.deleteUser(actor.id)
    if (deleted.error) throw deleted.error
  }
}
