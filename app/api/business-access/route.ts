import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { normalizeWorkspaceName, DEFAULT_TRIAL_PLAN } from '@/lib/accountOnboarding'
import { isTrustedBrowserMutation } from '@/lib/browserMutation'
import { resolveBrowserAuthOrigin } from '@/lib/authRedirect'
import { getAccountForAuthUser } from '@/lib/accountAccess'
import {
  applicationColumns, businessIdentity, invitationCookie, invitationHash, invitationMaxAge, isBusinessAccessAdmin, verifiedInvitation,
  type BusinessApplication,
} from '@/lib/businessAccess'
import { replovaMailer, replovaMailSettings, acceptedByMailer, smtpFailure } from '@/lib/replovaMailer'
import { getSupabaseAdmin } from '@/lib/supabase'
import { isUuid } from '@/lib/playbook'
import { DemoCalendarError, verifyDemoCalendar } from '@/lib/demoCalendar'

const reply = (body: object, status = 200) => NextResponse.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
})
const invalid = () => reply({ error: 'This invitation is unavailable or has expired.' }, 410)

export async function POST(request: Request) {
  const origin = resolveBrowserAuthOrigin(request)
  if (!origin || !isTrustedBrowserMutation(request, true)) return reply({ error: 'Invalid request origin.' }, 403)
  if (!request.headers.get('content-type')?.startsWith('application/json') ||
      Number(request.headers.get('content-length')) > 8192) return reply({ error: 'Invalid request.' }, 400)
  const body = await request.json().catch(() => null)
  if (!body) return reply({ error: 'Invalid request.' }, 400)

  try {
    const { jar, user } = await businessIdentity()
    if (body.action === 'open') {
      if (!invitationHash(body.token)) return invalid()
      const response = reply({ next: user ? '/accept-invite' : '/signin?next=%2Faccept-invite' })
      response.cookies.set(invitationCookie, body.token, {
        path: '/', httpOnly: true, sameSite: 'lax', secure: origin.startsWith('https:'), maxAge: 900,
      })
      return response
    }
    if (!user?.email) return reply({ error: 'Sign in with your verified email.' }, 401)
    const email = user.email.toLowerCase()
    const admin = getSupabaseAdmin()
    if (body.action === 'apply') {
      if (await getAccountForAuthUser(admin, user, { provision: false })) return reply({ next: '/dashboard' })
      const name = normalizeWorkspaceName(body.name)
      const url = typeof body.url === 'string' && body.url.length <= 500 ? URL.parse(body.url.trim()) : null
      const connection = typeof body.connection === 'string' ? body.connection.trim() : ''
      if (!name || !url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
          url.href.length > 500 || connection.length < 10 || connection.length > 1000)
        return reply({ error: 'Enter the business name, its public URL, and how the business can confirm your role.' }, 400)
      const { error } = await admin.from('business_access_applications').insert({
        applicant_id: user.id, email, business_name: name, business_url: url.href, connection,
      })
      if (error && error.code !== '23505') throw error
      return reply({ next: '/access-review' })
    }
    if (body.action === 'accept' || body.action === 'activate') {
      const token = jar.get(invitationCookie)?.value
      const application = await verifiedInvitation(user, token)
      if (!application) return invalid()
      if (body.action === 'accept') return reply({ next: application.state === 'active' ? '/dashboard' : '/activate-account' })
      const { data, error } = await admin.rpc('activate_business_access', {
        p_user: user.id, p_invite_hash: invitationHash(token), p_plan: DEFAULT_TRIAL_PLAN,
      })
      if (error) throw error
      return data ? reply({ next: '/dashboard' }) : invalid()
    }
    if (!isBusinessAccessAdmin(email)) return reply({ error: 'Business review access is required.' }, 403)
    if (body.action === 'mail-settings') {
      const { host, port, secure, username, minVersion } = replovaMailSettings()
      return reply({
        smtpSettings: {
          host, port, secure, minVersion,
          username: username && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username) ? username : null,
        },
      })
    }
    if (body.action === 'verify-calendar') {
      try {
        return reply({ calendar: await verifyDemoCalendar() })
      } catch (error) {
        const calendar = error instanceof DemoCalendarError
          ? { phase: error.phase, httpStatus: error.httpStatus, reason: error.reason } : undefined
        return reply({ error: 'The configured demo calendar could not be read.', calendar }, 503)
      }
    }
    if (body.action === 'verify-mail') {
      const mailer = replovaMailer()
      if (!mailer) return reply({ error: 'Invitation email is unavailable.' }, 503)
      try {
        await mailer.transport.verify()
        return reply({ smtpAuthenticated: true })
      } catch (error) {
        return reply({ error: 'Could not authenticate with the mail server.', smtp: smtpFailure(error) }, 503)
      }
    }
    if (!['approve', 'decline', 'resend'].includes(body.action) || !isUuid(body.id))
      return reply({ error: 'Invalid review decision.' }, 400)
    const note = typeof body.note === 'string' ? body.note.trim() : ''
    if (body.action !== 'resend' && (note.length < 5 || note.length > 1000))
      return reply({ error: 'Record how you verified the applicant’s connection or why you declined.' }, 400)

    const mailer = body.action === 'decline' ? null : replovaMailer()
    if (body.action !== 'decline' && !mailer) return reply({ error: 'Invitation email is unavailable.' }, 503)
    const token = mailer ? randomBytes(32).toString('base64url') : null
    const hash = invitationHash(token)
    const invite = token ? {
      invite_hash: hash, invite_sent_at: null, invite_expires_at: new Date(Date.now() + invitationMaxAge * 1000).toISOString(),
    } : {}
    const decision = body.action === 'resend' ? {} : {
      reviewer_id: user.id, decision_note: note, decided_at: new Date().toISOString(),
      state: body.action === 'decline' ? 'declined' : 'approved',
    }
    const update = admin.from('business_access_applications').update({ ...decision, ...invite })
      .eq('id', body.id).eq('state', body.action === 'resend' ? 'approved' : 'pending')
    if (body.action === 'resend') {
      update.lt('invite_expires_at', new Date(Date.now() + (invitationMaxAge - 60) * 1000).toISOString())
    }
    const { data, error } = await update.select(applicationColumns).maybeSingle<BusinessApplication>()
    if (error) throw error
    if (!data) return reply({ error: 'The application has changed. Reload before reviewing it.' }, 409)
    if (mailer && token) {
      const url = origin + '/accept-invite#invite=' + token
      try {
        const result = await mailer.transport.sendMail({
          from: { name: 'Replova', address: mailer.from }, to: data.email,
          subject: 'Your Replova business access was approved',
          text: 'Open this link and sign in with the email address that received it to activate your workspace. The invitation expires in seven days.\n\n' + url,
        })
        if (!acceptedByMailer(result.accepted, data.email)) throw new Error('Recipient not accepted')
        const sent = await admin.from('business_access_applications').update({ invite_sent_at: new Date().toISOString() })
          .eq('id', data.id).eq('invite_hash', hash)
        if (sent.error) throw sent.error
      } catch (error) {
        return reply({ error: 'Approval was saved. Invitation delivery is unconfirmed. Reload to review or send a fresh invitation.', smtp: smtpFailure(error) }, 503)
      }
    }
    return reply({ next: '/business-access-admin' })
  } catch {
    return reply({ error: 'Business access is temporarily unavailable. Please try again.' }, 503)
  }
}
