import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { escapePublicHtml, publicV5Response } from '@/lib/publicV5'
import { navItemPaths } from '@/components/marketing/NavItemIcon'
import { industryLinks } from '@/lib/marketingNavigation'
import { approvedMarketingPages } from '@/lib/publicV5Routes'

const industrySummaries: Record<(typeof industryLinks)[number][3], string> = {
  cup: 'Use guest feedback to earn repeat visits.',
  bed: 'Use guest feedback to earn rebookings.',
  building: 'Use resident feedback to aid renewals.',
  utensils: 'Use feedback to bring diners back.',
  bag: 'Use feedback to encourage repeat sales.',
  dumbbell: 'Use member feedback to keep members.',
  wrench: 'Use feedback to earn more return visits.',
}

function renderIndustryLinks() {
  return industryLinks.map(([name, , href, icon]) => `<a class="solution-link" href="${escapePublicHtml(href)}" data-solution-item>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${navItemPaths[icon]}"/></svg>
    <span><strong>${escapePublicHtml(name)}</strong><small>${escapePublicHtml(industrySummaries[icon])}</small></span>
  </a>`).join('')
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
  const markup = await readFile(join(process.cwd(), 'public-v5', 'approved', approved + '.html'), 'utf8')
  const localNavigation = markup.replace(/(<a\b[^>]*?\bhref=")https:\/\/www\.replova\.app\//g, '$1/')
  const html = approved === 'index'
    ? localNavigation.replaceAll('<!-- industry-links -->', renderIndustryLinks)
    : localNavigation
  return publicV5Response(approved, html)
}
