import { createHash } from 'node:crypto'
import type { Session } from '@supabase/supabase-js'

export const recoveryCookie = 'replova-password-recovery'

function verifiedSessionClaims(session: Session) {
  try {
    return JSON.parse(Buffer.from(session.access_token.split('.')[1], 'base64url').toString('utf8'))
  } catch {
    return null
  }
}

// Call only with a session previously validated by Supabase Auth.
export function recoverySessionProof(session: Session | null) {
  if (!session) return null
  const claims = verifiedSessionClaims(session)
  if (typeof claims?.session_id !== 'string') return null
  return createHash('sha256').update(session.user.id + ':' + claims.session_id).digest('hex')
}

export function recoveryCookieOptions(origin: string) {
  return { path: '/', httpOnly: true, secure: origin.startsWith('https:'), sameSite: 'lax' as const, maxAge: 900 }
}

export function recentEmailProof(session: Session) {
  const methods = verifiedSessionClaims(session)?.amr
  const now = Date.now() / 1000
  return Array.isArray(methods) && methods.some(method =>
    method?.method === 'otp' && typeof method.timestamp === 'number' && method.timestamp <= now + 60 && method.timestamp >= now - 900,
  )
}
