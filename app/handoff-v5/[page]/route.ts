import { cookies } from 'next/headers'
import { createClient } from '@/utils/supabase/server'
import { liveJourneys } from '@/lib/publicV5Journeys'
import { publicV5Response, publicV5Template } from '@/lib/publicV5'
import { publicV5Routes, type PublicV5Page } from '@/lib/publicV5Routes'
import { recoveryCookie, recoverySessionProof } from '@/lib/passwordRecovery'
import { safeRedirectPath } from '@/lib/safeRedirect'
import { renderJourneyPanel } from '@/lib/publicPagePanel'
import { businessAccessPortal } from '@/lib/businessAccessPortal'

function go(path: string) {
  return new Response(null, {
    status: 303,
    headers: { Location: path, 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  })
}

export async function GET(request: Request, context: { params: Promise<{ page: string }> }) {
  const { page: key } = await context.params
  if (key === 'access-review' || key === 'accept-invite' || key === 'activate-account' || key === 'business-access-admin')
    return businessAccessPortal(key)
  const query = new URL(request.url).searchParams
  let page = Object.hasOwn(publicV5Routes, key) ? key as PublicV5Page : '404'
  if (page === 'signin' && query.get('error') === 'invalid_link') page = 'expired-link'
  else if (page === 'signin' && query.get('purpose') === 'verify') page = 'verify-email'
  if (page === 'reset-password' && query.get('mode') === 'change') page = 'change-password'
  const protectedPage = page === 'account' || page === 'reset-password' || page === 'change-password'
  const jar = protectedPage || ['verify-email', 'reset-email', 'password-updated'].includes(page) ? await cookies() : null
  let userEmail: string | undefined
  if (protectedPage && jar) {
    const { auth } = createClient(jar)
    const { data: { user }, error } = await auth.getUser()
    if (error && error.name !== 'AuthSessionMissingError' && (!error.status || error.status >= 500))
      return publicV5Response('404', await publicV5Template('404'), 503)
    if (!user?.email_confirmed_at || !user.email)
      return go(page === 'reset-password' ? '/signin/expired?purpose=recover' : '/signin?next=' + encodeURIComponent(publicV5Routes[page]))
    if (page === 'reset-password') {
      const { data: { session } } = await auth.getSession()
      const proof = recoverySessionProof(session)
      if (!proof || jar.get(recoveryCookie)?.value !== proof) return go('/signin/expired?purpose=recover')
    }
    userEmail = user.email
  }
  const markup = await publicV5Template(page)
  let live = liveJourneys(page, markup, {
    userEmail,
    purpose: query.get('purpose') ?? query.get('type'),
    sent: jar?.get('replova-mail-state')?.value === page,
    saved: jar?.get('replova-password-saved')?.value === '1',
  })
  const next = safeRedirectPath(query.get('next'))
  if (next !== '/dashboard' && (page === 'signin' || page === 'expired-link')) {
    const returnQuery = new URLSearchParams({ next })
    live = live.replace(/href="(\/signin\/email-link|\/signin\/forgot-password|\/signin\/verify|\/onboard)"/g,
      (_, href: string) => 'href="' + href + '?' + returnQuery + '"')
  }
  if (['signin', 'create-account', 'verify-email', 'forgot-password', 'reset-email', 'reset-password',
    'change-password', 'password-updated', 'expired-link', 'account'].includes(page)) live = await renderJourneyPanel(live)
  return publicV5Response(page, live, page === '404' ? 404 : page === 'accept-invite' || page === 'activate-account' ? 410 : 200)
}
