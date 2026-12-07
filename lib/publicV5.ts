import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { indexedV5Pages, publicV5Routes, type PublicV5Page } from './publicV5Routes'
import { SITE_URL } from './seo'

export function escapePublicHtml(value: string) {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
  return value.replace(/[&<>"']/g, character => entities[character])
}

export function publicV5Link(file: string) {
  const match = /^([\w-]+)\.html(.*)$/.exec(file)
  if (match && Object.hasOwn(publicV5Routes, match[1])) return publicV5Routes[match[1] as PublicV5Page] + match[2]
  if (file.startsWith('./')) return '/' + file.slice(2)
  return file.replace(/^https:\/\/www\.replova\.app\//, '/')
}

export async function publicV5Template(page: PublicV5Page) {
  const source = await readFile(join(process.cwd(), 'public-v5', page + '.html'), 'utf8')
  return source.replace(/<base href="\/">/g, '').replace(
    /\b(href|src)="([^"]+)"/g,
    (_, attribute: string, url: string) => {
      const target = /^(media\/|[\w-]+\.(css|js)\b)/.test(url) ? '/v5/' + url : publicV5Link(url)
      const version = /^\/v5\/(journeys|booking)\.js\?/.test(target) ? '-staging2' :
        /^\/v5\/(site|pixel-field)\.js\?/.test(target) ? '-production1' : ''
      return attribute + '="' + target + version + '"'
    },
  )
}

export function publicV5Response(page: PublicV5Page, markup: string, status = 200, scriptFree = false) {
  const indexed = status === 200 && indexedV5Pages.has(page)
  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': indexed ? 'public, max-age=0, must-revalidate' : 'private, no-store',
    'Referrer-Policy': indexed ? 'strict-origin-when-cross-origin' : 'no-referrer',
  })
  if (indexed) {
    markup = markup.replace('<meta name="robots" content="noindex">', '')
    if (!markup.includes('rel="canonical"')) {
      markup = markup.replace('</head>', '<link rel="canonical" href="' + SITE_URL + publicV5Routes[page] + '"></head>')
    }
  } else {
    headers.set('X-Robots-Tag', 'noindex, nofollow')
  }
  if (scriptFree) {
    headers.set('Content-Security-Policy', "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
    headers.set('X-Frame-Options', 'DENY')
    markup = markup.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
  }
  return new Response(markup, { status, headers })
}
