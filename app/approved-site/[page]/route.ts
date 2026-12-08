import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { escapePublicHtml, publicV5Response } from '@/lib/publicV5'
import { navItemPaths } from '@/components/marketing/NavItemIcon'
import { industryLinks } from '@/lib/marketingNavigation'
import { approvedMarketingPages, demoBookingPages, informationPages } from '@/lib/publicV5Routes'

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

const informationTitles = {
  help: 'Help',
  privacy: 'Privacy Policy',
  terms: 'Terms of Service',
  refunds: 'Refund Policy',
}

const informationDescriptions = {
  help: 'Get help with Replova account access, team invitations, guest feedback, and demo bookings.',
  privacy: 'Learn how Replova collects, uses, protects, and retains account, review, and application data.',
  terms: 'Read the terms governing use of the Replova customer feedback and review management platform.',
  refunds: 'Review Replova trial, cancellation, downgrade, and refund terms for paid subscriptions.',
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
  const informationPage = informationPages.find(key => key === approved)
  const activePanel = demoPage ?? informationPage
  const sharedNavigation = approved === 'index' || Boolean(activePanel)
  const [markup, navigation, bookingDialog, informationPanels] = await Promise.all([
    readFile(join(directory, (sharedNavigation ? 'index' : approved) + '.html'), 'utf8'),
    sharedNavigation ? readFile(join(directory, 'navigation.html'), 'utf8') : '',
    sharedNavigation ? readFile(join(directory, 'book-demo.html'), 'utf8') : '',
    sharedNavigation ? readFile(join(directory, 'information-panels.html'), 'utf8') : '',
  ])
  const localNavigation = markup.replace(/(<a\b[^>]*?\bhref=")https:\/\/www\.replova\.app\//g, '$1/')
  let html = localNavigation
  if (sharedNavigation) {
    const panelMarkup = informationPage
      ? informationPanels.replace(
          new RegExp('(data-information-page="' + informationPage + '" data-title="[^"]+") hidden=""'),
          '$1',
        )
      : informationPanels
    const dialog = bookingDialog
      .replace('<!-- demo-page -->', activePanel ?? '')
      .replace('<!-- panel-label -->', informationPage ? informationPage + '-heading' : 'bookingHeading')
      .replaceAll('<!-- hide-booking -->', informationPage ? ' hidden' : '')
      .replace('<!-- information-pages -->', () => panelMarkup)
      .replace('<!-- demo-heading -->', !demoPage || demoPage === 'book-demo' ? 'Request a <em>demo.</em>' : demoTitles[demoPage] + '.')
    html = html.replace('<!-- marketing-navigation -->', navigation)
      .replaceAll('<!-- industry-links -->', renderIndustryLinks)
      .replace('<!-- booking-dialog -->', activePanel ? dialog.replace('<dialog ', '<dialog open ') : dialog)
  }
  const title = demoPage ? demoTitles[demoPage] : informationPage && informationTitles[informationPage]
  if (title) {
    html = html.replace(/<title>[^<]*<\/title>/, '<title>' + title + ' | Replova</title>')
  }
  if (informationPage) {
    html = html
      .replace(/(<meta property="og:title" content=")[^"]*/, '$1' + title + ' | Replova')
      .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*/g, '$1' + informationDescriptions[informationPage])
  }
  return publicV5Response(approved, html)
}
