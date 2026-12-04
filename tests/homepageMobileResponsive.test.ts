import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'

const root = process.cwd()

test('marketing header exposes an accessible animated mobile menu', async () => {
  const [header, mobileMenu, css] = await Promise.all([
    readFile(path.join(root, 'components/MarketingChrome.tsx'), 'utf8'),
    readFile(path.join(root, 'components/marketing/MobileMarketingNav.tsx'), 'utf8'),
    readFile(path.join(root, 'app/globals.css'), 'utf8'),
  ])

  assert.match(header, /<MobileMarketingNav tapHome=\{tapHome\} industry=\{industry\} \/>/)
  assert.match(mobileMenu, /aria-expanded=\{open\}/)
  assert.match(mobileMenu, /aria-controls="mobile-marketing-menu"/)
  assert.match(mobileMenu, /event\.key === 'Escape'/)
  assert.match(mobileMenu, /event\.key === 'Tab'/)
  assert.match(mobileMenu, /document\.body\.style\.overflow = 'hidden'/)
  assert.match(mobileMenu, /Products/)
  assert.match(mobileMenu, /Solutions/)
  assert.match(mobileMenu, /Company/)
  assert.match(mobileMenu, /Resources/)
  assert.match(mobileMenu, /Sign in/)
  assert.match(mobileMenu, /<DemoCta industry=/)
  assert.match(mobileMenu, /expandedGroup/)
  assert.match(mobileMenu, /aria-controls=\{submenuId\}/)
  assert.match(mobileMenu, /mobile-marketing-submenu/)
  assert.match(css, /\.mobile-marketing-menu-panel[\s\S]*transform: translate3d\(0, -12px, 0\)/)
  assert.match(css, /\.mobile-marketing-submenu[\s\S]*grid-template-rows: 0fr/)
  assert.match(css, /\.mobile-marketing-submenu\[data-open='true'\][\s\S]*grid-template-rows: 1fr/)
  assert.match(css, /\.mobile-marketing-menu-layer\[data-open='true'\][\s\S]*visibility: visible/)
})

test('homepage mobile layout stacks the booking action and the product preview', async () => {
  const [home, editorial, globalCss] = await Promise.all([
    readFile(path.join(root, 'app/page.tsx'), 'utf8'),
    readFile(path.join(root, 'app/editorial-home.css'), 'utf8'),
    readFile(path.join(root, 'app/globals.css'), 'utf8'),
  ])

  assert.match(home, /className="opening-copy"[\s\S]*?<DemoCta \/>[\s\S]*?<LiveDashboardDemo \/>/)
  assert.match(editorial, /@media\(max-width:760px\)[\s\S]*?\.opening-copy[^{]*\{\s*grid-template-columns:\s*minmax\(0,1fr\)/)
  assert.doesNotMatch(globalCss, /\.trusted-business/)
  assert.match(globalCss, /\.lp-footer-grid \{ padding: 52px 22px 24px; grid-template-columns: 1fr 1fr/)
})
