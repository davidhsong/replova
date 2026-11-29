import { createServerClient } from '@supabase/ssr'
import { NextRequest, NextResponse } from 'next/server'
import { getAuthCallbackRedirects } from '@/lib/authRedirect'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const rawType = searchParams.get('type')
  const type = rawType === 'magiclink' || rawType === 'signup' || rawType === 'email' || rawType === 'recovery'
    ? rawType
    : null
  const redirects = getAuthCallbackRedirects(req.url, type === 'recovery' ? '/update-password' : searchParams.get('next') ?? req.cookies.get('replova-auth-next')?.value ?? null)

  if (!redirects) {
    return NextResponse.json({ error: 'Invalid authentication callback origin.' }, { status: 400 })
  }

  const errorResponse = NextResponse.redirect(redirects.error)
  const failurePurpose=type==='recovery'||redirects.success.pathname==='/update-password'?'recover':type==='signup'?'verify':'link'
  redirects.error.searchParams.set('purpose',failurePurpose)
  errorResponse.headers.set('Location',redirects.error.href)
  const successResponse = NextResponse.redirect(redirects.success)

  for (const response of [errorResponse,successResponse]) {
    response.headers.set('Cache-Control', 'no-store')
    response.headers.set('Referrer-Policy', 'no-referrer')
  }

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
      if (code) {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code)
        if (!error && 'redirectType' in data && data.redirectType === 'recovery') {
          successResponse.headers.set('Location', new URL('/update-password', redirects.success).href)
        }
        authError = error
      } else if (tokenHash && type) {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
        authError = error
      }

      if (authError) return errorResponse

      successResponse.cookies.set('replova-auth-next', '', { path: '/auth/callback', maxAge: 0 })
      return successResponse
    } catch {
      return errorResponse
    }
  }

  return errorResponse
}
