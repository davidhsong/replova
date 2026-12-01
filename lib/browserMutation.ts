import { trustedAuthOrigins } from '@/lib/authRedirect'

export function isTrustedBrowserMutation(request: Request, requireOrigin = false): boolean {
  const site = request.headers.get('sec-fetch-site')
  if (site === 'cross-site' || site === 'same-site') return false

  const rawOrigin = request.headers.get('origin')
  if (rawOrigin === null) return !requireOrigin
  try {
    const origin = new URL(rawOrigin)
    const target = new URL(request.url)
    if (origin.origin !== rawOrigin || !['http:', 'https:'].includes(origin.protocol)) return false
    if (origin.origin === target.origin) return true
    // Use the canonical allowlist when the hosting adapter uses an internal URL.
    return origin.protocol === target.protocol
      && origin.host === request.headers.get('host')
      && trustedAuthOrigins().has(origin.origin)
  } catch {
    return false
  }
}
