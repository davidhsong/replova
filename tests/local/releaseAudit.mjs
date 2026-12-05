import assert from 'node:assert/strict'
import { readdir, writeFile } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import { checkAccessibility } from './checkAccessibility.mjs'

const sizes = [
  [1920, 1080],
  [1440, 900],
  [1280, 800],
  [1024, 768],
  [768, 1024],
  [390, 844],
]
export async function checkRelease(fixture) {
  const { page, client, origin, output, location, workspace, session, workflow } = fixture
  const query = async (sql, args = []) => (await client.query(sql, args)).rows[0]
  const actor = session.user.id,
    site = location.id
  await query('insert into career_admins(email) values($1)', [session.user.email])
  const review = await query(
    "insert into reviews(restaurant_id,author,rating,review_text,review_timestamp) values($1,'Synthetic guest',4,'Clear instructions.',extract(epoch from now())::bigint) returning id",
    [site],
  )
  const source = await query(
    "select save_operating_knowledge(null,0,$1,$2,$3,'Pickup timing','pickup','Business information','Record promised and actual collection times.','Manual entry','Approved',current_date,null) id",
    [workspace.id, actor, site],
  )
  const connection = await query(
    "insert into youtube_connections(user_id,channel_id,channel_title,access_token_encrypted,refresh_token_encrypted,token_expires_at) values($1,'release_fixture','Synthetic channel','fixture','fixture',0) returning id",
    [actor],
  )
  await query(
    "insert into youtube_videos(connection_id,channel_id,video_id,title) values($1,'release_fixture','fixture_video','Synthetic video')",
    [connection.id],
  )
  await query(
    "insert into youtube_playlists(connection_id,channel_id,playlist_id,title) values($1,'release_fixture','fixture_playlist','Synthetic playlist')",
    [connection.id],
  )
  const dynamic = {
    'agents/[agent]': 'agents/workflows',
    'reviews/[id]': 'reviews/' + review.id,
    'knowledge/[source]': 'knowledge/' + source.id,
    'playbooks/[id]': 'playbooks/' + workflow.id,
    'youtube/videos/[videoId]': 'youtube/videos/fixture_video',
    'youtube/playlists/[playlistId]': 'youtube/playlists/fixture_playlist',
  }
  const files = await readdir('app/dashboard', { recursive: true })
  const paths = files
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => /(^|\/)page\.tsx$/.test(f))
    .map((f) => f.replace(/\/?page\.tsx$/, ''))
    .sort()
  const extra = [
    '?legacy=1',
    'playbooks?legacy=1',
    'feedback?legacy=1',
    'playbook?view=tasks',
    'playbook?view=review',
  ]
  const results = []
  const failures = []
  const mark =
    'nextjs-portal{display:none!important}body::after{content:"Synthetic test workspace";position:fixed;bottom:4px;right:8px;font:11px system-ui;background:white;color:#343833;padding:3px 7px;z-index:99999;pointer-events:none}'
  const routes = process.argv.includes('--lifecycle-only')
    ? []
    : process.argv.includes('--release-recheck')
      ? ['?legacy=1']
      : [...paths, ...extra]
  for (const route of routes) {
    const segment = dynamic[route] ?? route
    assert.ok(!segment.includes('['), 'Missing fixture for ' + route)
    const path = '/dashboard' + (segment.startsWith('?') ? segment : segment ? '/' + segment : '')
    const name = (route.startsWith('?') ? 'overview' + route : route || 'overview')
      .replaceAll(/[^\w-]+/g, '-')
      .replace(/-$/, '')
    const row = { route: route || '/', loadMs: 0, samples: [], errors: [] }
    const onError = (e) => row.errors.push(e.message)
    page.on('pageerror', onError)
    try {
      await page.setViewportSize({ width: 1440, height: 900 })
      const began = performance.now()
      const response = await page.goto(origin + path, { waitUntil: 'networkidle', timeout: 45000 })
      row.loadMs = Math.round(performance.now() - began)
      row.status = response?.status()
      row.destination = new URL(page.url()).pathname
      assert.equal(row.status, 200)
      assert.equal(row.destination, route === 'review-requests' ? '/dashboard' : path.split('?')[0])
      assert.doesNotMatch(
        await page.locator('body').innerText(),
        /Dashboard unavailable|Something went wrong|Application error/,
      )
      row.resources = await page.evaluate(() => {
        const entries = performance
          .getEntriesByType('resource')
          .filter((item) => item.name.startsWith(location.origin))
        return {
          count: entries.length,
          scriptBytes: entries
            .filter((e) => e.initiatorType === 'script')
            .reduce((n, e) => n + e.transferSize, 0),
          repeated: [...new Set(entries.map((e) => e.name))]
            .filter((url) => entries.filter((e) => e.name === url).length > 1)
            .map((url) => new URL(url).pathname),
        }
      })
      row.heading = (await page.locator('h1').allTextContents()).join(' / ')
      assert.equal(
        await page.evaluate(() =>
          performance
            .getEntriesByType('resource')
            .some((entry) => new URL(entry.name).pathname === '/api/dashboard/chat'),
        ),
        false,
        'Hidden chat should not fetch starter suggestions',
      )
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height })
        await page.evaluate(async () => {
          await document.fonts.ready
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        })
        const sample = {
          width,
          height,
          overflow: await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth)),
        }
        row.samples.push(sample)
        if (sample.overflow > 1) failures.push(name + ' overflow ' + width + ' ' + sample.overflow)
        await page.screenshot({
          path: output + '/' + name + '-' + width + '.jpg',
          type: 'jpeg',
          quality: 76,
          style: mark,
          caret: 'initial',
        })
        if (width === 390 || width === 1440) {
          try {
            await checkAccessibility(page, name + ' ' + width)
            sample.axe = 'passed'
          } catch (e) {
            sample.axe = e.message.split('\n')[0]
            failures.push(sample.axe)
          }
        }
      }
    } catch (e) {
      row.errors.push(String(e.message).split('\n')[0])
    } finally {
      page.off('pageerror', onError)
    }
    failures.push(...row.errors.map((e) => route + ' ' + e))
    results.push(row)
    await writeFile(output + '/routes.json', JSON.stringify(results, null, 2))
    console.log(
      (route || 'overview') +
        ' ' +
        row.status +
        ' ' +
        row.samples.length +
        ' viewports; ' +
        row.errors.length +
        ' runtime errors',
    )
  }
  await writeFile(output + '/findings.json', JSON.stringify(failures, null, 2))
  const { checkLifecycle } = await import('./releaseLifecycle.mjs')
  await checkLifecycle(fixture)
  await checkAccountControls(fixture)
  await checkWorkspaceNavigation(fixture, mark).catch(async error => {
    await page.screenshot({ path: output + '/navigation-failure.jpg', type: 'jpeg', quality: 80, style: mark })
    throw error
  })
  assert.deepEqual(failures, [])
}

async function checkAccountControls({ page, client, origin, session, location }) {
  await client.query('update accounts set terms_accepted_at=null where auth_user_id=$1', [session.user.id])
  await page.goto(origin + '/dashboard/settings')
  const terms = page.getByRole('dialog', { name: /Welcome to Replova/ })
  const agreement = terms.getByRole('checkbox')
  await agreement.waitFor()
  await agreement.focus()
  await page.keyboard.press('Escape')
  assert.ok(await terms.isVisible())
  for (let index = 0; index < 9; index++) {
    await page.keyboard.press('Tab')
    assert.ok(
      await terms.evaluate(
        (el) => el.contains(document.activeElement) || document.activeElement === document.body,
      ),
    )
  }
  await agreement.check()
  await terms.getByRole('button', { name: 'Start my free trial' }).click()
  await terms.waitFor({ state: 'hidden' })
  const selected = await page.request.post(origin + '/api/active-location', {
    headers: { origin },
    data: { restaurantId: location.id },
  })
  assert.equal(selected.status(), 200)
  await page.reload()
  await page.getByRole('button', { name: 'Reply automation' }).click()
  await page.getByLabel('Alert at or below').selectOption('2')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.getByText('Saved.', { exact: true }).waitFor()
  assert.equal(
    (
      await client.query('select negative_threshold from restaurant_settings where restaurant_id=$1', [
        location.id,
      ])
    ).rows[0].negative_threshold,
    2,
  )
  await page.getByRole('button', { name: 'Report branding' }).click()
  await page.getByRole('link', { name: /Upgrade to Agency for branded reports/ }).waitFor()
  console.log('Passed required agreement, keyboard focus, scoped alert preferences and report branding gate.')
}


async function checkWorkspaceNavigation({ page, origin, output }, mark) {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(origin + '/dashboard/agents')
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' })
  const star = page.getByRole('button', { name: 'Star Workspace investigation', exact: true })
  await star.click()
  await page.getByRole('button', { name: 'Starred', exact: true }).click()
  assert.equal(await page.getByRole('link', { name: 'Workspace investigation', exact: true }).count(), 1)
  assert.equal(await page.getByRole('link', { name: 'Provider coordination', exact: true }).count(), 0)
  await star.click()
  await page.getByText('No matching agents.').waitFor()
  await page.getByRole('button', { name: 'Collapse navigation', exact: true }).click()
  await page.waitForFunction(() => Math.round(document.querySelector('#dashboard-navigation').getBoundingClientRect().width) === 58)
  await page.getByRole('button', { name: 'Open account menu' }).click()
  await page.getByRole('menuitem', { name: 'Settings' }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Expand navigation', exact: true }).click()

  await page.getByRole('link', { name: 'New conversation', exact: true }).click()
  const composer = page.getByRole('textbox', { name: 'Your question' })
  await composer.fill('')
  const recents = page.getByRole('navigation', { name: 'Recent conversations' })
  const saved = recents.getByRole('link', { name: 'Pickup delays', exact: true }).first()
  const savedUrl = await saved.getAttribute('href')
  await saved.click()
  await page.waitForURL(url => url.pathname + url.search === savedUrl, { timeout: 8000 })
    .catch(async error => {
      throw new Error('Could not reopen the saved investigation. ' + (await page.locator('main').innerText()).slice(0, 1400), { cause: error })
    })
  await page.getByRole('heading', { name: 'Pickup delays', exact: true }).waitFor()
  await page.getByRole('link', { name: 'New conversation', exact: true }).click()
  await page.getByRole('textbox', { name: 'Your question' }).waitFor()
  await recents.getByRole('link', { name: 'View history' }).click()
  const history = page.getByRole('dialog', { name: 'Conversation history' })
  await history.getByRole('button', { name: 'Pin', exact: true }).first().click()
  await history.getByRole('button', { name: 'Unpin', exact: true }).first().waitFor()
  await page.keyboard.press('Escape')
  await recents.getByText('◆', { exact: true }).first().waitFor()

  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Open navigation', exact: true }).click()
  const drawer = page.getByRole('dialog', { name: 'Workspace navigation' })
  await drawer.waitFor()
  await page.screenshot({ path: output + '/mobile-navigation.jpg', type: 'jpeg', quality: 80, style: mark })
  await drawer.getByRole('button', { name: 'Search workspace' }).click()
  await page.getByRole('combobox', { name: 'Find a page, location or feedback' }).fill('playbooks')
  await page.keyboard.press('Enter')
  await page.waitForURL('**/dashboard/playbooks')
  await page.getByRole('navigation', { name: 'Playbook library views' }).getByRole('link', { name: 'Procedure library' }).click()
  await page.waitForURL('**/dashboard/playbook')
  console.log('Passed starred agents, collapsed account controls, recent conversations and mobile search.')
}
