import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { publicV5Response } from '@/lib/publicV5'
import { approvedMarketingPages } from '@/lib/publicV5Routes'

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
  return publicV5Response(approved, localNavigation)
}
