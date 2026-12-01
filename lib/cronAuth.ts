import type { NextRequest } from 'next/server'
import { createHash, timingSafeEqual } from 'node:crypto'

export function isAuthorizedCron(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  const authorization = req.headers.get('authorization')
  if (!secret || !authorization || authorization.length > 4096) return false
  const digest = (text: string) => createHash('sha256').update(text).digest()
  return timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`))
}
