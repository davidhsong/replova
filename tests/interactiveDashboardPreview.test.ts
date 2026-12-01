import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('public pages share the full dashboard frame with one sample page', async () => {
  for (const path of ['app/page.tsx','app/products/replova-ai/page.tsx','app/dashboard-preview/page.tsx']) {
    const page = await readFile(path,'utf8')
    assert.match(page, /<LiveDashboardDemo\s*\/>/)
    assert.doesNotMatch(page, /<InteractiveDashboardPreview/)
  }
})

test('public overview uses sample feedback and offers only a booking reply', async () => {
  const sample = await readFile('components/marketing/LiveDashboardDemo.tsx','utf8')
  const frame = await readFile('components/marketing/FeedbackDashboard.tsx','utf8')
  const chat = await readFile('components/marketing/PublicDemoChat.tsx','utf8')
  assert.match(sample, /Sample responses this week/)
  assert.match(sample, /Sample workspace/)
  assert.match(sample, /<DashboardNavigation variant="side" overviewOnly/)
  assert.match(frame, /sidebar:ReactNode; assistant:ReactNode/)
  assert.match(sample, /<PublicDemoChat/)
  assert.match(chat, /<IndustryDemoLink[^>]*>\{publicDemoReply\}/)
  for (const source of [sample,frame,chat]) {
    assert.doesNotMatch(source, /WorkspaceFrame|fetch\s*\(|getSupabase|href=/)
  }
})

test('overview reveals the chart then both rails and scales the canvas intact on mobile', async () => {
  const stylesheet = await readFile('components/marketing/FeedbackDashboard.module.css','utf8')
  assert.match(stylesheet, /animation:preview-chart.*[\s\S]+animation:preview-left.*[\s\S]+animation:preview-right/)
  assert.match(stylesheet, /prefers-reduced-motion:no-preference/)
  assert.match(stylesheet, /transform:scale\(/)
  assert.match(stylesheet, /grid-template-columns:184px minmax\(0,1fr\) 238px/)
  assert.doesNotMatch(stylesheet, /max-width/)
})
