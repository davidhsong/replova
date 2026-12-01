import { createHash } from 'node:crypto'

export const digestDeviceToken = (value: string) => createHash('sha256').update(value).digest('hex')
export const normalizeDeviceClaim = (value: string) => value.trim().toUpperCase().replace(/-/g, '')
export const isDeviceSecret = (value: string) => /^[A-Za-z0-9_-]{43}$/.test(value)

export function deviceSetupOrigin() {
  for (const value of [
    process.env.DEVICE_PUBLIC_ORIGIN,
    process.env.NEXT_PUBLIC_BASE_URL,
    process.env.NEXT_PUBLIC_APP_URL,
  ]) {
    if (!value) continue
    const url = new URL(value)
    if (url.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(url.hostname)) return url.origin
  }
  return 'https://www.replova.app'
}
