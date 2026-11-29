import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { normalizeOnboardingEmail, isExistingAuthIdentityError } from '@/lib/accountOnboarding'
import { resolveBrowserAuthOrigin } from '@/lib/authRedirect'
import { safeRedirectPath } from '@/lib/safeRedirect'
import { validNewPassword } from './passwordPolicy'

export type PasswordAction = 'signup' | 'login' | 'resend' | 'recover' | 'update'

export async function passwordRequest(request: Request, action: PasswordAction) {
  const reply = (body: Record<string, unknown>, status = 200) =>
    NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
  const origin = resolveBrowserAuthOrigin(request)
  if (!origin) return reply({ error: 'Invalid request origin.' }, 403)
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
    return reply({ error: 'Account access is temporarily unavailable.' }, 503)
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return reply({ error: 'Invalid request.' }, 400)
  const email = normalizeOnboardingEmail(body.email)
  if (!email && action !== 'update') return reply({ error: 'Enter a valid email address.' }, 400)
  const password = body.password
  if ((action === 'signup' || action === 'update') && !validNewPassword(password))
    return reply({ error: 'Use a password or passphrase of at least 15 characters.' }, 400)

  const jar = await cookies()
  const auth = createClient(jar).auth
  const redirectTo = origin + '/auth/callback'
  if (action === 'login') {
    if (typeof password !== 'string' || !password) return reply({ error: 'Enter your password.' }, 400)
    const { data, error } = await auth.signInWithPassword({ email: email!, password })
    if (error || !data.user?.email_confirmed_at) {
      if (data.session) await auth.signOut({scope:'local'})
      return reply({ error: error?.code === 'email_not_confirmed' ? 'Verify your email first. You can request another verification email.' : 'Email or password is incorrect.' }, 401)
    }
    return reply({ next: safeRedirectPath(typeof body.next === 'string' ? body.next : null) })
  }
  if (action === 'update') {
    const { data: { user } } = await auth.getUser()
    if (!user?.email_confirmed_at) return reply({ error: 'Open a new recovery email to continue.' }, 401)
    const { error } = await auth.updateUser({ password })
    return error ? reply({ error: 'Unable to change this password. Request a new recovery email or choose another password.' }, 400) : reply({ next: '/dashboard' })
  }
  const { error } = action === 'signup'
    ? await auth.signUp({ email: email!, password, options: { emailRedirectTo: redirectTo } })
    : action === 'resend'
      ? await auth.resend({ type: 'signup', email: email!, options: { emailRedirectTo: redirectTo } })
      : await auth.resetPasswordForEmail(email!, { redirectTo })
  if (error?.code === 'weak_password') return reply({error:'Choose a longer, less common passphrase.'},400)
  if (error?.status === 429) return reply({ error: 'Please wait before requesting another email.' }, 429)
  if (error && !isExistingAuthIdentityError(error.message) && error.code !== 'user_not_found') {
    return reply({ error: 'The email request could not be completed. Please try again later.' }, 503)
  }
  jar.set('replova-auth-next', action === 'recover' ? '/update-password' : safeRedirectPath(typeof body.next === 'string' ? body.next : null), {
    httpOnly: true, secure: origin.startsWith('https:'), sameSite: 'lax', path: '/auth/callback', maxAge: 3600,
  })
  return reply({ sent: true })
}
