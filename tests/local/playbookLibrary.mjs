import assert from 'node:assert/strict'
import { checkAccessibility } from './checkAccessibility.mjs'

export async function checkPlaybookLibrary({ page, client, origin, location, device, workspace, output }) {
  page.setDefaultTimeout(60000)
  await page.setViewportSize({ width: 1440, height: 900 })
  const base = origin + '/dashboard/playbooks'
  const heading = (name) => page.getByRole('heading', { name, exact: true })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const link = (name) => page.getByRole('link', { name, exact: true })
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    await page.locator('[data-part="center"]').evaluate((el) => el.scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({
      path: output + '/' + name + '.png',
      style:
        'nextjs-portal{display:none!important}body::after{content:"Synthetic test workspace";position:fixed;bottom:5px;right:8px;font:11px system-ui;background:white;color:#343833;padding:3px 7px;z-index:99999}',
    })
  }
  await client.query(
    `insert into tap_feedback(id,location_id,placard_id,rating,comment,is_test,analysis_status,themes)
 select gen_random_uuid(),$1,$2,2,'The restroom was dirty.',false,'ready','[{"name":"Cleanliness","polarity":"concern","excerpt":"The restroom was dirty."}]' from generate_series(1,3)`,
    [location.id, device.id],
  )
  await page.goto(origin + '/dashboard/themes?location=' + location.id)
  await link('Restroom cleanliness').click()
  await page.waitForURL((u) => u.pathname === '/dashboard/themes' && u.searchParams.has('pattern'))
  const issueUrl = page.url()
  await link('Draft playbook from this issue').click()
  await button('Generate draft').click()
  await heading('Proposed playbook').waitFor()
  await page.waitForURL((u) => u.searchParams.has('proposal'))
  const proposalUrl = page.url()
  await button('Approve proposal').click()
  await button('Apply approved version').click()
  await heading('Restroom cleanliness response').waitFor()
  const detail = page.url(),
    id = new URL(detail).searchParams.get('book')
  assert.ok(id)
  await page.goto(issueUrl)
  await heading('Reporting frequency').waitFor()
  await button('Investigate with Replova AI').click()
  await page.waitForURL((u) => u.pathname === '/dashboard/assistant' && u.searchParams.has('conversation'))
  await button('Details').click()
  await page.locator('summary').filter({ hasText: 'Restroom cleanliness response' }).first().waitFor()
  await page.goto(detail)
  await link('Draft corrective action ↗').click()
  await button('Save draft').click()
  await button('Submit for approval').click()
  await button('Approve proposal').click()
  await button('Begin recommendation review').click()
  await page
    .getByLabel('Review result')
    .fill('The owner reviewed the reported area and documented the next check.')
  await button('Record completion').click()
  await page.getByText(/Owner approval · Approved · Revision 5/).waitFor()
  await page.goto(detail)
  await page
    .getByText(/Completed/)
    .first()
    .waitFor()
  await checkAccessibility(page, 'Playbook detail')
  await shot('playbook-detail')
  await link('Edit current version').click()
  await page.getByLabel('Reason for this version').fill('Clarify owner review after inspection')
  await page
    .locator('textarea[name="restrictions"]')
    .fill('Review the inspection record before proposing an action.')
  await button('Save version').click()
  await page.getByText('Approved version 2', { exact: true }).waitFor()
  await page.goto(detail + '&version=1')
  await page
    .getByText(/Historical version/)
    .first()
    .waitFor()
  assert.ok((await page.locator('body').innerText()).includes('Completed'))
  await page.goto(base)
  await link('Restroom cleanliness response').waitFor()
  await checkAccessibility(page, 'Playbook library')
  await shot('playbook-library')
  await page.getByRole('searchbox').fill('Restroom')
  await button('Apply filters').click()
  await page.waitForURL((u) => u.searchParams.get('search') === 'Restroom')
  assert.equal(await link('Customer handoff').count(), 0)
  const version = (
    await client.query('select current_version from playbook_library where workspace_id=$1 and id=$2', [
      workspace.id,
      id,
    ])
  ).rows[0]
  assert.equal(version.current_version, 2)
  await page.goto(proposalUrl)
  await link('Open applied playbook').waitFor()
  console.log(
    'PASS first-party issue generation, separate approval and application, agent retrieval, authorized corrective work, historical version evidence, filtering and accessibility.',
  )
}
