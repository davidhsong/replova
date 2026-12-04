import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('authenticated dashboard layout retains its server-side access boundary', () => {
  const layout = readFileSync('app/dashboard/layout.tsx', 'utf8')

  const ownership = readFileSync('lib/dashboardOwnership.ts','utf8')
  assert.match(ownership,/auth\.getUser\(\)/)
  assert.match(ownership, /user.email_confirmed_at/ )
  assert.match(ownership, /getAccountForAuthUser\(admin,user\)/)
  assert.match(layout, /DashboardAppShell/)
  assert.match(layout, /'\/dashboard\/feedback-demo'/)
})

test('dashboard navigation contains only working authenticated destinations', () => {
  const sidebar = readFileSync('app/dashboard/DashboardSidebar.tsx', 'utf8')

  assert.match(sidebar, /Switch product/)
  assert.doesNotMatch(sidebar, /More tools/)
  assert.match(sidebar, /Billing/)
  assert.match(sidebar, /Settings/)
  assert.match(sidebar, /Sign out/)
  const menu = sidebar.slice(sidebar.indexOf('id="dashboard-account-menu"'), sidebar.indexOf('ref={accountTrigger}'))
  assert.doesNotMatch(menu,/Review center|Manage (Tap|Dot) placements|Channel automation/)
  assert.equal((menu.match(/role="menuitem"/g) ?? []).length,3)
})

test('private chat checks scope and entitlement before a budgeted read-only answer', () => {
  const route = readFileSync('app/api/dashboard/chat/route.ts','utf8')
  for (const check of ['pilotContext()', 'getPlanLimits(account.plan)', 'body.workspace?.id !== workspace.id', ".eq('location_id',location.id)", 'createStructuredResponse','turnId:body.turnId']) assert.ok(route.includes(check))
  assert.doesNotMatch(route,/demoDataset|\.insert\(|\.update\(/)
})

test('dashboard shell is responsive, reduced-motion aware, and locally scoped', () => {
  const shell = readFileSync('components/dashboard/shell/WorkspaceFrame.tsx', 'utf8')
  const header = readFileSync('components/dashboard/shell/DashboardHeader.tsx', 'utf8')
  const css = readFileSync('components/dashboard/shell/DashboardShell.module.css', 'utf8')

  assert.match(header, /aria-controls="dashboard-navigation"/)
  assert.match(header, /aria-controls="ask-replova-panel"/)
  assert.match(shell, /event\.key !== 'Escape'/)
  assert.match(shell, /replova:close-assistant/)
  assert.match(shell, /replova:close-feedback-recovery/)
  assert.ok(css.includes('(max-width:1099px)'))
  assert.ok(css.includes('(prefers-reduced-motion:reduce)'))
  assert.ok(css.includes('300ms cubic-bezier(.4,0,.2,1)'))
})
