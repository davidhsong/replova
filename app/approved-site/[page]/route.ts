import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { escapePublicHtml, publicV5Response } from '@/lib/publicV5'
import { publicNavigation } from '@/lib/publicPagePanel'
import { approvedMarketingPages, demoBookingPages, informationPages, publicV5Routes } from '@/lib/publicV5Routes'

import { SITE_DESCRIPTION, SITE_LOGO_PATH, SITE_NAME, SITE_SHARE_IMAGE, SITE_TITLE, SITE_URL, siteStructuredData } from '@/lib/seo'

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
  integrations: 'Integrations',
  'customer-retention-research': 'Customer feedback and retention research',
}

const informationDescriptions = {
  help: 'Get help with Replova account access, team invitations, guest feedback, and demo bookings.',
  privacy: 'Learn how Replova collects, uses, protects, and retains account, review, and application data.',
  terms: 'Read the terms governing use of the Replova customer feedback and review management platform.',
  refunds: 'Review Replova trial, cancellation, downgrade, and refund terms for paid subscriptions.',
  integrations: 'Explore Replova connectors for documents, email, messaging, scheduling, reviews, and point of sale.',
  'customer-retention-research': 'Read published research on customer reviews, service recovery, and repeat purchases.',
}

function renderMarketingMetadata(title: string, description: string, url: string) {
  const data = url === SITE_URL + '/'
    ? '<script type="application/ld+json">' + JSON.stringify(siteStructuredData).replace(/</g, '\\u003c') + '</script>'
    : ''
  return `<title>${escapePublicHtml(title)}</title>
  <meta name="description" content="${escapePublicHtml(description)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${SITE_NAME}">
  <meta property="og:url" content="${escapePublicHtml(url)}">
  <meta property="og:title" content="${escapePublicHtml(title)}">
  <meta property="og:description" content="${escapePublicHtml(description)}">
  <meta property="og:image" content="${escapePublicHtml(SITE_SHARE_IMAGE.url)}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="${SITE_SHARE_IMAGE.width}">
  <meta property="og:image:height" content="${SITE_SHARE_IMAGE.height}">
  <meta property="og:image:alt" content="Replova logo">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${escapePublicHtml(title)}">
  <meta name="twitter:description" content="${escapePublicHtml(description)}">
  <meta name="twitter:image" content="${escapePublicHtml(SITE_SHARE_IMAGE.url)}">
  <meta name="twitter:image:alt" content="Replova logo">
  <link rel="icon" type="image/png" sizes="${SITE_SHARE_IMAGE.width}x${SITE_SHARE_IMAGE.height}" href="${SITE_LOGO_PATH}">
  ${data}`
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
    sharedNavigation ? publicNavigation() : '',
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
    const title = demoPage ? demoTitles[demoPage] : informationPage && informationTitles[informationPage]
    const description = informationPage ? informationDescriptions[informationPage] : demoPage
      ? 'Schedule a Replova walkthrough and see how private customer feedback fits into your existing workflow.'
      : SITE_DESCRIPTION
    html = html.replace('<!-- page-metadata -->', () => renderMarketingMetadata(
      title ? title + ' | ' + SITE_NAME : SITE_TITLE, description, SITE_URL + publicV5Routes[approved],
    ))
      .replace('<!-- home-title -->', escapePublicHtml(SITE_TITLE))
      .replace('<!-- marketing-navigation -->', navigation)
      .replace('<!-- booking-dialog -->', activePanel ? dialog.replace('<dialog ', '<dialog open ') : dialog)
  }
  return publicV5Response(approved, html)
}
