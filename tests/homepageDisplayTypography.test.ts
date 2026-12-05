import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('public heroes and major sections share the homepage display typography', async () => {
  const [styles, home, hero, faq, closing] = await Promise.all([
    'app/editorial-public.css',
    'app/page.tsx',
    'components/marketing/MarketingPage.tsx',
    'components/marketing/HomeFaq.tsx',
    'components/marketing/ClosingDemo.tsx',
  ].map(file => readFile(file, 'utf8')))

  assert.match(styles, /:is\(\.editorial-home, \.marketing-editorial\) #main-content \.editorial-title\s*\{[^}]+var\(--editorial-face\)/)
  assert.match(styles, /:is\(\.editorial-home, \.marketing-editorial\) #main-content \.opening-copy h1\s*\{/)
  assert.match(home, /className="opening-copy">\s*<EditorialTitle level=\{1\}/)
  assert.match(hero, /className="opening-copy">\s*<EditorialTitle level=\{1\}/)
  assert.match(faq, /<EditorialTitle[^>]+lead="A few things" accent="worth knowing\."/)
  assert.doesNotMatch(faq, /<Eyebrow>/)
  assert.match(closing, /<EditorialTitle[^>]+lead="See Replova"/)
})
