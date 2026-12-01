import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('public pages share a reduced overview', async () => {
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
  assert.match(frame, /Illustrative data/)
  assert.match(sample, /<PublicDemoChat/)
  assert.match(chat, /<IndustryDemoLink[^>]*>\{publicDemoReply\}/)
  for (const source of [sample,frame,chat]) {
    assert.doesNotMatch(source, /WorkspaceFrame|DashboardNavigation|fetch\s*\(|getSupabase|href=/)
  }
})

test('overview reveal respects reduced motion and the preview is hidden on mobile', async () => {
  const stylesheet = await readFile('components/marketing/FeedbackDashboard.module.css','utf8')
  assert.match(stylesheet, /@keyframes overview-reveal/)
  assert.match(stylesheet, /prefers-reduced-motion:no-preference/)
  assert.match(stylesheet, /@media\(max-width:899px\)\s*\{\s*\.preview\s*\{\s*display:none;/)
})
