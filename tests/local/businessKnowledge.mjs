import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { checkAccessibility } from './checkAccessibility.mjs'
export async function checkKnowledge({
  page,
  browser,
  origin,
  client,
  session,
  secondSession,
  workspace,
  location,
  output,
}) {
  await mkdir(output, { recursive: true })
  const base = origin + '/dashboard/knowledge'
  const first = 'Give the customer a written collection window.',
    second = 'Offer the customer a callback from the shift lead.'
  async function shot(name) {
    await page.evaluate(() => {
      const mark = document.createElement('small')
      mark.id = 'synthetic-label'
      mark.textContent = 'Synthetic test workspace'
      mark.style.cssText =
        'position:fixed;bottom:6px;right:8px;background:white;padding:3px;z-index:9999;color:#333'
      document.body.append(mark)
    })
    await page.screenshot({ path: output + '/' + name + '.png' })
    await page.locator('#synthetic-label').evaluate((el) => el.remove())
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(base + '?add=1')
  await page.getByLabel('Source name').fill('Reception delays')
  await page.getByLabel('Operating topic').fill('Delay')
  await page.getByLabel('Category', { exact: true }).selectOption('Policy')
  await page.getByLabel('Applies to').selectOption(location.id)
  await page.getByLabel('Approval status').selectOption('Approved')
  const upload = (name, bytes) =>
    page
      .locator('input[type=file]')
      .setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(bytes) })
  await upload('invalid.pdf', 'PDF fixture')
  await page.getByRole('button', { name: 'Save version' }).click()
  await page.getByRole('alert').filter({ hasText: /UTF-8/ }).waitFor()
  assert.equal(await page.getByLabel('Source name').inputValue(), 'Reception delays')
  await upload('broken.txt', Buffer.from([255, 254, 255]))
  await page.getByRole('button', { name: 'Save version' }).click()
  await page.getByText('The file must contain UTF-8 text.').waitFor()
  await upload('guidance.txt', first)
  await page.getByRole('button', { name: 'Save version' }).click()
  await page.getByRole('heading', { name: 'Reception delays' }).waitFor()
  const id = new URL(page.url()).pathname.split('/').pop()
  await shot('source-version')
  await page.goto(base)
  await page.getByRole('heading', { name: 'Source directory' }).waitFor()
  await checkAccessibility(page, 'business knowledge directory')
  await shot('source-directory')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await shot('source-directory-phone')
  async function ask(p) {
    await p.goto(origin + '/dashboard/assistant')
    await p
      .getByRole('textbox', { name: 'Your question' })
      .fill('What should we do about a delay at reception?')
    await p.getByRole('button', { name: 'Send question' }).click()
    await p.getByRole('button', { name: /View evidence/ }).waitFor()
    await p.waitForFunction(() => !document.querySelector('[aria-label="Stop answer"]'))
    return (
      await client.query('select answer,evidence from assistant_turns where conversation_id=$1', [
        new URL(p.url()).searchParams.get('conversation'),
      ])
    ).rows[0]
  }
  const a = await ask(page)
  assert.ok(a.answer.includes(first))
  assert.equal(a.evidence.sources.find((s) => s.kind === 'Knowledge').version, 1)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page
    .getByRole('button', { name: /View evidence/ })
    .last()
    .click()
  await page.locator('summary').filter({ hasText: 'Reception delays' }).click()
  await shot('grounded-recommendation')
  const otherW = (
    await client.query(
      'select w.id from business_workspaces w join accounts a on a.id=w.account_id where a.auth_user_id=$1',
      [secondSession.user.id],
    )
  ).rows[0].id
  async function save(w, user, site, text, source = null, expected = 0, status = 'Approved', expires = null) {
    return (
      await client.query(
        "select save_operating_knowledge($1,$2,$3,$4,$5,'Delay guidance','Delay','Policy',$6,'Manual entry',$7,'2020-01-01',$8) id",
        [source, expected, w, user, site, text, status, expires],
      )
    ).rows[0].id
  }
  await save(otherW, secondSession.user.id, null, second)

  await client.query('update accounts set terms_accepted_at=now() where auth_user_id=$1', [
    secondSession.user.id,
  ])
  const other = await browser.newContext()
  try {
    await other.addCookies([
      {
        name: 'sb-127-auth-token',
        value: 'base64-' + Buffer.from(JSON.stringify(secondSession)).toString('base64url'),
        url: origin,
      },
    ])
    const tab = await other.newPage()
    await tab.goto(base)
    await tab.getByRole('link', { name: 'Delay guidance', exact: true }).waitFor()
    await client.query(
      "insert into restaurants(workspace_id,owner_email,name,active,pilot_timezone) values($1,$2,'Synthetic second location',true,'UTC')",
      [otherW, secondSession.user.email],
    )
    const b = await ask(tab)
    assert.ok(b.answer.includes(second))
    assert.ok(!b.answer.includes(first))
    const denied = await tab.goto(base + '/' + id)
    if (denied.status() !== 404)
      await tab
        .getByRole('heading', { name: 'Source unavailable' })
        .waitFor()
        .catch(async (err) => {
          throw Error(err.message + ' ' + (await tab.locator('main').innerText()).slice(-900))
        })
    assert.equal(await tab.getByRole('heading', { name: 'Reception delays' }).count(), 0)
  } finally {
    await other.close()
  }
  async function match(site) {
    return (
      await client.query("select * from match_operating_knowledge($1,$2,array['delay'])", [
        workspace.id,
        site,
      ])
    ).rows
  }
  assert.equal((await match(null)).length, 0)
  const conflict = await save(workspace.id, session.user.id, location.id, second)
  assert.ok((await match(location.id)).every((v) => v.conflict))
  await save(workspace.id, session.user.id, location.id, second, conflict, 1, 'Archived')
  await save(workspace.id, session.user.id, location.id, first, id, 1, 'Draft')
  assert.equal((await match(location.id)).length, 0)
  await assert.rejects(save(workspace.id, session.user.id, location.id, first, id, 1))
  await assert.rejects(save(otherW, secondSession.user.id, location.id, first))
  await save(workspace.id, session.user.id, location.id, first, id, 2, 'Approved', '2021-01-01')
  assert.equal((await match(location.id)).length, 0)
  await page.goto(base + '/' + id + '?version=1')
  await page.getByText(/Superseded/).waitFor()
  await page.getByText(first, { exact: true }).waitFor()
  await page.getByRole('link', { name: 'Current version' }).click()
  await page.getByText('Edit, replace or archive', { exact: true }).click()
  await page.getByLabel('Operational guidance').fill('Give each customer an updated collection window.')
  await page.getByLabel('Expires on').fill('')
  await page.getByLabel('Approval status').selectOption('Approved')
  await page.getByRole('button', { name: 'Save version' }).click()
  await page
    .getByText(/Version 4 · Approved/)
    .waitFor({ timeout: 8000 })
    .catch(async (e) => {
      throw Error(
        e.message +
          ' ' +
          (await page.locator('main').innerText()).slice(-2200) +
          ' persisted ' +
          JSON.stringify(await match(location.id)),
      )
    })
  assert.equal((await match(location.id))[0].version, 4)
  const privileges = (
    await client.query(
      "select has_table_privilege('authenticated','operating_knowledge_versions','INSERT') writer, has_table_privilege('anon','operating_source_directory','SELECT') reader, has_table_privilege('service_role','operating_knowledge_versions','UPDATE') overwrite",
    )
  ).rows[0]
  assert.deepEqual(privileges, { writer: false, reader: false, overwrite: false })
  console.log(
    'Passed upload validation, text processing, source directory, version citations, draft and expiry exclusion, conflicts, concurrent edits, owner and location boundaries, and two-business recommendation grounding.',
  )
}
