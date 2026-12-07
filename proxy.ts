import { type NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/middleware'
import { isTrustedBrowserMutation } from '@/lib/browserMutation'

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
  if (path !== '/dashboard' && !path.startsWith('/dashboard/')) return NextResponse.next()
  request.headers.set('x-replova-pathname', request.nextUrl.pathname)
  request.headers.set('x-replova-return', path === '/api/dashboard/connections/drive/callback'
    ? '/dashboard/connections' : request.nextUrl.pathname + request.nextUrl.search)
  const client = createClient(request)
  // Refresh expiring cookies where writes are possible. The Dashboard server
  // render verifies the user before loading any workspace data.
  const { data: { session }, error } = await client.supabase.auth.getSession()
  if (!session && (!error || error.name === 'AuthSessionMissingError')) {
    const target = new URL('/signin', request.url)
    target.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search)
    const response = NextResponse.redirect(target)
    for (const cookie of client.supabaseResponse.cookies.getAll()) response.cookies.set(cookie)
    return response
  }
  return client.supabaseResponse
}

export const config = {
  matcher: ['/dashboard/:path*', '/api/:path*'],
}
