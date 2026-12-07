import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { normalizeOnboardingEmail, isExistingAuthIdentityError } from '@/lib/accountOnboarding'
import { resolveBrowserAuthOrigin } from '@/lib/authRedirect'
import { safeRedirectPath } from '@/lib/safeRedirect'
import { validNewPassword } from './passwordPolicy'
import { recoveryCookie, recoveryCookieOptions, recoverySessionProof } from './passwordRecovery'
import { getAccountForAuthUser } from './accountAccess'
import { getSupabaseAdmin } from './supabase'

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
    return reply(
      { field: 'password', error: 'Enter a password.' },
      400,
    )
  if ((action === 'signup' || action === 'update') && body.confirmation !== password)
    return reply({ field: 'password', error: 'Passwords don’t match.' }, 400)

  const jar = await cookies()
  const stateCookieOptions = { httpOnly: true, secure: origin.startsWith('https:'), sameSite: 'lax' as const, maxAge: 600 }
  const auth = createClient(jar).auth
  const redirectTo = origin + (action === 'signup' || action === 'resend' ? '/auth/confirm' : '/auth/callback')
  if (action === 'login') {
    if (typeof password !== 'string' || !password)
      return reply({ error: 'Enter your password.' }, 400)
    const { data, error } = await auth.signInWithPassword({ email: email!, password })
    if (error || !data.user?.email_confirmed_at) {
      if (data.session) await auth.signOut({ scope: 'local' })
      if (error?.code === 'email_not_confirmed')
        return reply(
          { code: 'email_not_confirmed', error: 'Verify your email before signing in.' },
          401,
        )
      return reply({ error: 'Email or password is incorrect.' }, 401)
    }
    const next = safeRedirectPath(typeof body.next === 'string' ? body.next : null)
    if (['/accept-invite', '/activate-account', '/access-review', '/business-access-admin'].includes(next.split(/[?#]/, 1)[0]))
      return reply({ next })
    try {
      return reply({ next: await getAccountForAuthUser(getSupabaseAdmin(), data.user) ? next : '/access-review' })
    } catch {
      return reply({ error: 'Account access could not be checked. Please try again.' }, 503)
    }
  }
  if (action === 'update') {
    const {
      data: { user },
    } = await auth.getUser()
    if (!user?.email_confirmed_at)
      return reply({ error: 'Open a new recovery email to continue.' }, 401)
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : ''
    if (!currentPassword) {
      const { data: { session } } = await auth.getSession()
      const proof = recoverySessionProof(session)
      if (!proof || jar.get(recoveryCookie)?.value !== proof)
        return reply({ error: 'Open a new recovery email to continue.' }, 401)
    }
    const { error } = await auth.updateUser({
      password,
      ...(currentPassword
        ? { current_password: currentPassword }
        : {}),
      ...(typeof body.nonce === 'string' ? { nonce: body.nonce } : {}),
    })
    if (!error) {
      jar.set('replova-password-saved', '1', { ...stateCookieOptions, path: '/signin/password-saved' })
      jar.set(recoveryCookie, '', { ...recoveryCookieOptions(origin), maxAge: 0 })
      return reply({ next: '/dashboard' })
    }
    if (error.code === 'same_password')
      return reply(
        { field: 'password', error: 'Choose a password different from your current password.' },
        400,
      )
    if (error.code === 'weak_password')
      return reply({ field: 'password', error: error.message }, 400)
    if (/current.password/i.test(error.message + ' ' + error.code))
      return reply(
        { challenge: 'current', error: 'Enter your current password to confirm this change.' },
        400,
      )
    if (error.code === 'reauthentication_not_valid')
      return reply(
        {
          challenge: 'nonce',
          error:
            'The verification code is invalid or expired. Request a fresh reset link if needed.',
        },
        400,
      )
    if (error.code === 'reauthentication_needed' || error.code === 'reauth_nonce_missing') {
      const result = await auth.reauthenticate()
      if (result.error)
        return reply(
          { error: 'Unable to send a verification code. Try again later.' },
          result.error.status === 429 ? 429 : 400,
        )
      return reply(
        { challenge: 'nonce', error: 'Enter the verification code sent to your email.' },
        400,
      )
    }
    return reply(
      {
        field: 'password',
        error:
          'Your password could not be updated. Request a new recovery link or choose another password.',
      },
      400,
    )
  }
  const { error } =
    action === 'signup'
      ? await auth.signUp({ email: email!, password, options: { emailRedirectTo: redirectTo } })
      : action === 'resend'
        ? await auth.resend({
            type: 'signup',
            email: email!,
            options: { emailRedirectTo: redirectTo },
          })
        : await auth.resetPasswordForEmail(email!, { redirectTo })
  if (error?.code === 'weak_password')
    return reply({ field: 'password', error: error.message }, 400)
  if (error?.status === 429)
    return reply({ error: 'Please wait before requesting another email.' }, 429)
  const duplicateSignup = action === 'signup' && error && isExistingAuthIdentityError(error.message)
  if (error && !duplicateSignup && error.code !== 'user_not_found') {
    return reply(
      { error: 'The email request could not be completed. Please try again later.' },
      503,
    )
  }
  if (action === 'recover') jar.set(
    'replova-auth-next',
    '/update-password',
    {
      httpOnly: true,
      secure: origin.startsWith('https:'),
      sameSite: 'lax',
      path: '/auth/callback',
      maxAge: 3600,
    },
  )
  jar.set('replova-mail-state', action === 'recover' ? 'reset-email' : 'verify-email', { ...stateCookieOptions, path: '/signin' })
  return reply({ sent: true })
}
