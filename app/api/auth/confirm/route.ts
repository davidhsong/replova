import { createHash, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { resolveBrowserAuthOrigin } from '@/lib/authRedirect'
import type { NextRequest } from 'next/server'

const proofName = 'replova-confirmed-signup'
const proofFor = (user: string, credential: string) =>
  createHash('sha256').update(JSON.stringify([user, credential])).digest('hex')

export async function POST(request: NextRequest) {
  const origin = resolveBrowserAuthOrigin(request)
  const reply = (status: number) => new NextResponse(null, {
    status, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  })
  if (!origin || !request.headers.get('content-type')?.startsWith('application/json')) return reply(403)
  const input = await request.json().catch(() => null)
  const code = typeof input?.code === 'string' ? input.code : null
  const hash = typeof input?.token_hash === 'string' ? input.token_hash : null
  const credential = hash ?? code
  if (!credential || credential.length > 512 || !/^[\w-]+$/.test(credential)) return reply(400)

  const success = reply(204)
  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: values => values.forEach(({ name, value, options }) => success.cookies.set(name, value, options)),
    },
  })
  try {
    const proof = request.cookies.get(proofName)?.value
    if (proof && /^[a-f0-9]{64}$/.test(proof)) {
      const { data: { user }, error } = await client.auth.getUser()
      if (error && error.status && error.status >= 500) return reply(503)
      const expected = user?.email_confirmed_at && proofFor(user.id, credential)
      if (expected && timingSafeEqual(Buffer.from(proof), Buffer.from(expected))) return success
    }
    const verified = hash
      ? await client.auth.verifyOtp({ token_hash: hash, type: 'signup' })
      : await client.auth.exchangeCodeForSession(code!)
    const { data: { session, user }, error } = verified
    if (error && (!error.status || error.status >= 500)) return reply(503)
    if (error || !session || !user?.email_confirmed_at ||
      ('redirectType' in verified.data && verified.data.redirectType === 'recovery')) return reply(400)
    success.cookies.set(proofName, proofFor(user.id, credential), {
      httpOnly: true, secure: origin.startsWith('https:'), sameSite: 'lax', path: '/api/auth/confirm', maxAge: 30 * 86400,
    })
    return success
  } catch {
    return reply(503)
  }
}
