import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { escapePublicHtml } from '@/lib/publicV5'
import { navItemPaths } from '@/components/marketing/NavItemIcon'
import { industryLinks } from '@/lib/marketingNavigation'

const industrySummaries: Record<(typeof industryLinks)[number][3], string> = {
  cup: 'Build guest loyalty by spotting what makes visits inconsistent.',
  bed: 'Protect rebookings by resolving what guests flag most often.',
  building: 'Catch resident concerns early to support lease renewals.',
  utensils: 'Bring diners back by fixing the problems they report most.',
  bag: 'Find what costs you repeat sales and give staff a next step.',
  dumbbell: 'Retain members by acting on the concerns they raise.',
  wrench: 'Earn repeat business by addressing what erodes customer trust.',
}

function renderIndustryLinks() {
  return industryLinks.map(([name, , , icon]) => `<div class="solution-link" role="listitem">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${navItemPaths[icon]}"/></svg>
    <span><strong>${escapePublicHtml(name)}</strong><small>${escapePublicHtml(industrySummaries[icon])}</small></span>
  </div>`).join('')
}

export async function publicNavigation(standalone = false) {
  const template = await readFile(join(process.cwd(), 'public-v5', 'approved', 'navigation.html'), 'utf8')
  const navigation = template.replaceAll('<!-- industry-links -->', renderIndustryLinks)
  if (!standalone) return navigation
  return navigation.replaceAll('href="#', 'href="/#')
    .replace('href="/#top"', 'href="/"')
    .replaceAll(' data-dashboard-jump', '')
}

export async function renderJourneyPanel(markup: string) {
  const navigation = await publicNavigation(true)
  return markup
    .replace(/<link rel="stylesheet" href="\/v5\/site\.css[^"]*">/,
      '<link rel="stylesheet" href="/v5/landing-redesign.css">')
    .replace('</head>', '<link rel="stylesheet" href="/v5/public-page-panel.css"><meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content"></head>')
    .replace(/<meta name="viewport" content="width=device-width,initial-scale=1">/, '')
    .replace(/<header class="flowMast">[\s\S]*?<\/header>/, () => '<div class="public-page-frame">' + navigation)
    .replace(/<main\b[^>]*>([\s\S]*?)<\/main>/, (_match, content: string) =>
      '<div class="public-page-panel"><a class="public-panel-close" href="/" aria-label="Close panel">&times;</a><main id="main" class="public-page-scroll panel-scroll journey-panel">' +
      content + '</main></div></div>')
    .replace(/<footer class="flowFoot">[\s\S]*?<\/footer>/, '')
}
