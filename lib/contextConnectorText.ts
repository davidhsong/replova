import { convert } from 'html-to-text'

export const driveDocument = 'application/vnd.google-apps.document'
export const driveScope = 'https://www.googleapis.com/auth/drive.file'
export const externalId = /^[A-Za-z0-9_-]{1,250}$/
export const textLimit = 180_000

export function searchTerms(question: string) {
  const common = new Set('the and what where when which should could would this that our for about from with into can does are how please workspace'.split(' '))
  return [...new Set(question.toLowerCase().match(/[\p{L}\p{N}]{2,64}/gu) ?? [])]
    .filter(word => !common.has(word)).slice(0, 20)
}

export function matchingPassage(body: string, terms: string[], length = 1800) {
  if (body.length <= length) return body
  let best = 0, score = -1
  for (let start = 0; start < body.length; start += Math.floor(length / 2)) {
    const text = body.slice(start, start + length).toLowerCase()
    const next = terms.filter(word => text.includes(word)).length
    if (next > score) {
      best = start
      score = next
    }
  }
  return body.slice(best, best + length)
}

type GmailPart = {
  mimeType?: string
  filename?: string
  headers?: {name: string; value: string}[]
  body?: { data?: string; attachmentId?: string }
  parts?: GmailPart[]
}

export function gmailText(part: GmailPart, depth = 0): string {
  if (depth > 12 || part.filename || part.body?.attachmentId ||
      part.headers?.some(h => h.name.toLowerCase() === 'content-disposition' && /^attachment\b/i.test(h.value)))
    return ''
  if (['text/plain', 'text/html'].includes(part.mimeType || '') && typeof part.body?.data === 'string') {
    const body = Buffer.from(part.body.data.slice(0, textLimit * 2), 'base64url').toString('utf8').replaceAll('\0', '')
    return part.mimeType === 'text/plain' ? body : convert(body, {
      wordwrap: false,
      selectors: [
        { selector: 'a', options: { ignoreHref: true } },
        { selector: 'img', format: 'skip' },
        { selector: 'blockquote', format: 'skip' },
        { selector: '.gmail_quote', format: 'skip' },
      ],
    }).slice(0, textLimit)
  }
  if (!part.mimeType?.startsWith('multipart/')) return ''
  const children = (part.parts ?? []).slice(0, 40)
  if (part.mimeType === 'multipart/alternative') {
    const plain = children.find(p => p.mimeType === 'text/plain')
    return (plain && gmailText(plain, depth + 1)) || children.map(p => gmailText(p, depth + 1)).find(Boolean) || ''
  }
  let text = ''
  for (const child of children) {
    const next = gmailText(child, depth + 1)
    if (next) text += (text ? '\n' : '') + next
    if (text.length >= textLimit) break
  }
  return text.slice(0, textLimit)
}
