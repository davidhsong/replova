import { createServerClient } from '@supabase/ssr'
import { NextRequest, NextResponse } from 'next/server'
import { getAuthCallbackRedirects } from '@/lib/authRedirect'
import { recoveryCookie, recoveryCookieOptions, recoverySessionProof } from '@/lib/passwordRecovery'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const rawType = searchParams.get('type')
  const nextCookie = req.cookies.get('replova-auth-next')?.value
  const emailChangeDestination = '/dashboard/settings?emailChange=confirmed'
  const oneAddressConfirmed = !code && !tokenHash && nextCookie === emailChangeDestination &&
    searchParams.get('message') === 'Confirmation link accepted. Please proceed to confirm link sent to the other email'
  const type = rawType === 'magiclink' || rawType === 'signup' || rawType === 'email' || rawType === 'recovery' || rawType === 'email_change'
    ? rawType
    : null
  const redirects = getAuthCallbackRedirects(req.url, type === 'recovery' ? '/update-password' : oneAddressConfirmed
    ? '/dashboard/settings?emailChange=remaining'
    : type === 'email_change' ? emailChangeDestination : searchParams.get('next') ?? nextCookie ?? null)

  if (!redirects) {
    return NextResponse.json({ error: 'Invalid authentication callback origin.' }, { status: 400 })
  }

  if (type === 'signup' && tokenHash) {
    const entry = new URL('/auth/confirm', redirects.success)
    entry.hash = new URLSearchParams({ type: 'signup', token_hash: tokenHash }).toString()
    return NextResponse.redirect(entry, { headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
  }

  if (type === 'recovery' || redirects.success.pathname === '/update-password') {
    redirects.error.searchParams.set('purpose', 'recover')
  } else if (type === 'signup') {
    redirects.error.searchParams.set('purpose', 'verify')
  }
  const errorResponse = NextResponse.redirect(redirects.error)
  const successResponse = NextResponse.redirect(redirects.success)

  for (const response of [errorResponse,successResponse]) {
    response.headers.set('Cache-Control', 'no-store')
    response.headers.set('Referrer-Policy', 'no-referrer')
  }

  if (oneAddressConfirmed) return successResponse

  if (code || (tokenHash && type)) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return req.cookies.getAll()
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              successResponse.cookies.set(name, value, options)
            )
          },
        },
      }
    )

    try {
      let authError: Error | null = null
      let recoveryProof: string | null = null
      if (code) {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code)
        if (!error && 'redirectType' in data && data.redirectType === 'recovery') {
          successResponse.headers.set('Location', new URL('/update-password', redirects.success).href)
          recoveryProof = recoverySessionProof(data.session)
        } else if (!error && type === 'recovery') {
          recoveryProof = recoverySessionProof(data.session)
        }
        authError = error
      } else if (tokenHash && type) {
        const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
        authError = error
        if (!error && type === 'recovery') recoveryProof = recoverySessionProof(data.session)
        if (!error && type === 'email_change' && !data.session)
          return NextResponse.redirect(new URL('/dashboard/settings?emailChange=remaining', redirects.success), {
            headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
          })
      }

      if (authError) return errorResponse
      if (recoveryProof) successResponse.cookies.set(recoveryCookie, recoveryProof, recoveryCookieOptions(redirects.success.origin))

      successResponse.cookies.set('replova-auth-next', '', { path: '/auth/callback', maxAge: 0 })
      return successResponse
    } catch {
      return errorResponse
    }
  }

  return errorResponse
}
