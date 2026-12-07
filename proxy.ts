import { type NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/middleware'
import { isTrustedBrowserMutation } from '@/lib/browserMutation'
import { getAccountForAuthUser } from '@/lib/accountAccess'
import { getSupabaseAdmin } from '@/lib/supabase'

const identityAndPublicApi = /^(?:\/api\/(?:business-access|demo|cron|public)(?:\/|$)|\/api\/auth\/(?:confirm|magic-link|password|session|signup)(?:\/|$)|\/api\/(?:careers|webhooks)(?:\/|$)|\/api\/(?:waitlist|review-requests\/track)$)/

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  // Google delivers these events server-to-server. The handler verifies both Google ID tokens.
  if (request.method === 'POST' && /^\/api\/connectors\/gmail\/(open|choose|share)$/.test(path))
    return NextResponse.next()
  const unsafeMethod = !['GET', 'HEAD', 'OPTIONS'].includes(request.method)
  // Stripe validates its signature against the raw body in the route handler.
  if (unsafeMethod && path !== '/api/webhooks/stripe' &&
      !isTrustedBrowserMutation(request, path === '/api/account/delete')) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
  }
  const dashboard = path === '/dashboard' || path.startsWith('/dashboard/')
  if (!dashboard && (!path.startsWith('/api/') || identityAndPublicApi.test(path))) return NextResponse.next()
  request.headers.set('x-replova-pathname', request.nextUrl.pathname)
  request.headers.set('x-replova-return', path === '/api/dashboard/connections/drive/callback'
    ? '/dashboard/connections' : request.nextUrl.pathname + request.nextUrl.search)
  const client = createClient(request)
  // Refresh expiring cookies where writes are possible. The Dashboard server
  // render verifies the user before loading any workspace data.
  const { data: { session }, error } = await client.supabase.auth.getSession()
  if (!session && dashboard && (!error || error.name === 'AuthSessionMissingError')) {
    const target = new URL('/signin', request.url)
    target.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search)
    const response = NextResponse.redirect(target)
    for (const cookie of client.supabaseResponse.cookies.getAll()) response.cookies.set(cookie)
    return response
  }
  if (session && path !== '/dashboard/applicants') {
    const reply = (status: number, message: string) => NextResponse.json({ error: message }, {
      status, headers: { 'Cache-Control': 'private, no-store' },
    })
    const { data: { user }, error: userError } = await client.supabase.auth.getUser()
    if (userError && (!userError.status || userError.status >= 500)) return reply(503, 'Account access could not be checked.')
    if (!user?.email_confirmed_at) return reply(401, 'Sign in with a verified email.')
    try {
      if (!await getAccountForAuthUser(getSupabaseAdmin(), user)) {
        const response = dashboard ? NextResponse.redirect(new URL('/access-review', request.url)) :
          reply(403, 'Business access approval is required.')
        response.headers.set('Cache-Control', 'private, no-store')
        for (const cookie of client.supabaseResponse.cookies.getAll()) response.cookies.set(cookie)
        return response
      }
    } catch {
      return reply(503, 'Account access could not be checked.')
    }
  }
  return client.supabaseResponse
}

export const config = {
  matcher: ['/dashboard/:path*', '/api/:path*'],
}
