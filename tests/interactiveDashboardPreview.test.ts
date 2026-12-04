import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('public pages share the signed-in Overview presentation', async () => {
  for (const path of ['app/page.tsx','app/products/replova-core/page.tsx','app/dashboard-preview/page.tsx']) {
    assert.match(await readFile(path,'utf8'), /<LiveDashboardDemo\s*\/>/)
  }
  const frame = await readFile('app/dashboard-preview/frame/page.tsx','utf8')
  const shell = await readFile('app/dashboard-preview/frame/OverviewDemoShell.tsx','utf8')
  assert.match(frame, /<DashboardSidebarContent overviewOnly/)
  assert.match(frame, /<OverviewView preview/)
  assert.match(shell, /<WorkspaceFrame/)
  assert.match(shell, /overviewOnly:true/)
  assert.doesNotMatch(frame, /workspaceScope|workspaceSummary|Supabase/)
})

test('the public assistant replies locally with a booking link', async () => {
  const chat = await readFile('components/marketing/DemoChat.tsx','utf8')
  assert.match(chat, /if \(publicPreview\) \{[\s\S]+?answer:publicDemoDetail[\s\S]+?return[\s\S]+?await fetch/)
  assert.match(chat, /href="\/demo" target="_top">\{publicDemoReply\}/)
})

test('preview shows the desktop navigation and opens the assistant on demand', async () => {
  const shell = await readFile('components/dashboard/shell/WorkspaceFrame.tsx','utf8')
  const frame = await readFile('components/marketing/FeedbackDashboard.tsx','utf8')
  const css = await readFile('components/marketing/FeedbackDashboard.module.css','utf8')
  assert.match(shell, /\[sampleCollapsed, setSampleCollapsed\] = useState\(false\)/)
  assert.match(shell, /\[desktopChat, setDesktopChat\] = useState\(false\)/)
  assert.doesNotMatch(shell, /sidebarTimer|assistantTimer/)
  assert.match(frame, /<iframe[^>]+src="\/dashboard-preview\/frame"/)
  assert.match(css, /width:1440px; height:800px/)
  assert.match(css, /transform:scale\(/)
  assert.match(css, /@media\(max-width:600px\)[\s\S]*?width:100%; height:100%; transform:none/)
})
