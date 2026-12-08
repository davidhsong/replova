import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { escapePublicHtml, publicV5Response } from '@/lib/publicV5'
import { navItemPaths } from '@/components/marketing/NavItemIcon'
import { industryLinks } from '@/lib/marketingNavigation'
import { approvedMarketingPages, demoBookingPages } from '@/lib/publicV5Routes'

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

const demoTitles: Record<(typeof demoBookingPages)[number], string> = {
  'book-demo': 'Request a demo',
  'demo-details': 'Your demo details',
  'demo-confirmed': 'Demo booking',
  'manage-demo': 'Manage your demo',
  'demo-cancelled': 'Demo booking',
}

export const dynamic = 'force-static'
export const dynamicParams = false

export function generateStaticParams() {
  return approvedMarketingPages.map(page => ({ page }))
}

export async function GET(_request: Request, context: { params: Promise<{ page: string }> }) {
  const { page } = await context.params
  const approved = approvedMarketingPages.find(key => key === page)
  if (!approved) return new Response(null, { status: 404 })
  const directory = join(process.cwd(), 'public-v5', 'approved')
  const demoPage = demoBookingPages.find(key => key === approved)
  const sharedNavigation = approved === 'index' || Boolean(demoPage)
  const [markup, navigation] = await Promise.all([
    readFile(join(directory, (demoPage ? 'book-demo' : approved) + '.html'), 'utf8'),
    sharedNavigation ? readFile(join(directory, 'navigation.html'), 'utf8') : '',
  ])
  const localNavigation = markup.replace(/(<a\b[^>]*?\bhref=")https:\/\/www\.replova\.app\//g, '$1/')
  let html = localNavigation
  if (sharedNavigation) {
    const header = demoPage
      ? navigation.replace('href="#top"', 'href="/"').replace(/href="#(connections|comparison)"/g, 'href="/#$1"')
      : navigation
    html = html.replace('<!-- marketing-navigation -->', header).replaceAll('<!-- industry-links -->', renderIndustryLinks)
  }
  if (demoPage) {
    html = html.replace('data-page="book-demo"', `data-page="${demoPage}"`)
      .replace('<!-- demo-title -->', demoTitles[demoPage])
      .replace('<!-- demo-heading -->', demoPage === 'book-demo' ? 'Request a <em>demo.</em>' : demoTitles[demoPage] + '.')
  }
  return publicV5Response(approved, html)
}
