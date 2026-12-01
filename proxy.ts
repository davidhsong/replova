import { type NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/middleware'

export async function proxy(request: NextRequest) {
  request.headers.set('x-replova-pathname', request.nextUrl.pathname)
  request.headers.set('x-replova-return', request.nextUrl.pathname + request.nextUrl.search)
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
  matcher: ['/dashboard/:path*'],
}
