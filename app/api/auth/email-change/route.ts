import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { normalizeOnboardingEmail } from '@/lib/accountOnboarding'
import { resolveBrowserAuthOrigin } from '@/lib/authRedirect'
import { getSupabaseAdmin } from '@/lib/supabase'
import { createClient } from '@/utils/supabase/server'

export async function POST(request: Request) {
  const reply = (body: Record<string, unknown>, status = 200) =>
    NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
  const origin = resolveBrowserAuthOrigin(request)
  if (!origin) return reply({ error: 'Invalid request origin.' }, 403)

  const body = await request.json().catch(() => null)
  const email = normalizeOnboardingEmail(body?.email)
  if (!email) return reply({ error: 'Enter a valid new email address.' }, 400)
  if (typeof body?.password !== 'string' || !body.password || body.password.length > 1024)
    return reply({ error: 'Enter your current password.' }, 400)

  const jar = await cookies()
  const { auth } = createClient(jar)
  const { data: { user }, error: sessionError } = await auth.getUser()
  if (sessionError && (sessionError.status ?? 0) >= 500)
    return reply({ error: 'Could not verify your session. Try again.' }, 503)
  const currentEmail = normalizeOnboardingEmail(user?.email)
  if (!user?.email_confirmed_at || !currentEmail)
    return reply({ error: 'Sign in again to change your email address.' }, 401)
  if (email === currentEmail) return reply({ error: 'Enter an address different from your current email.' }, 400)

  const admin = getSupabaseAdmin()
  const owner = await admin.from('accounts').select('id').eq('auth_user_id', user.id)
    .eq('owner_email', currentEmail).maybeSingle()
  if (owner.error) return reply({ error: 'Could not verify the account. Try again.' }, 503)
  if (!owner.data) return reply({ error: 'This action requires a verified owner account.' }, 403)

  // Check the password in a separate session so an existing session and its
  // MFA assurance remain in place for the protected account update.
  const verifier = createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const proof = await verifier.auth.signInWithPassword({ email: currentEmail, password: body.password })
  if (proof.error?.status === 429) return reply({ error: 'Too many attempts. Try again later.' }, 429)
  if (proof.error && (proof.error.status ?? 0) >= 500) return reply({ error: 'Could not verify your password. Try again.' }, 503)
  if (proof.data.session) await verifier.auth.signOut({ scope: 'local' })
  if (proof.error || proof.data.user?.id !== user.id)
    return reply({ error: 'Your current password is incorrect. Use password recovery if you need to reset it.' }, 401)

  const [account, locations] = await Promise.all([
    admin.from('accounts').select('id', { count: 'exact', head: true }).eq('owner_email', email),
    admin.from('restaurants').select('id', { count: 'exact', head: true }).eq('owner_email', email),
  ])
  if (account.error || locations.error) return reply({ error: 'Could not check the address. Try again.' }, 503)
  if (account.count || locations.count) return reply({ error: 'That address cannot be used. Choose another email.' }, 409)

  const prepared = await admin.rpc('prepare_owner_email_change', { p_user: user.id, p_email: email })
  if (prepared.error) return reply({ error: 'Could not prepare the email change. Try again.' }, 503)
  if (!prepared.data) return reply({ error: 'Please wait before requesting another confirmation.' }, 429)

  const { error } = await auth.updateUser({ email }, { emailRedirectTo: origin + '/auth/callback' })
  if (error?.status === 429) return reply({ error: 'Please wait before requesting another confirmation.' }, 429)
  if (error?.code === 'email_exists' || error?.code === 'user_already_exists')
    return reply({ error: 'That address cannot be used. Choose another email.' }, 409)
  if (error?.code === 'insufficient_aal')
    return reply({ error: 'Complete your two-step verification and try again.' }, 403)
  if (error) return reply({ error: 'Could not send the confirmation emails. Try again later.' }, 503)

  jar.set('replova-auth-next', '/dashboard/settings?emailChange=confirmed', {
    httpOnly: true, secure: origin.startsWith('https:'), sameSite: 'lax', path: '/auth/callback', maxAge: 3600,
  })
  return reply({ sent: true })
}
