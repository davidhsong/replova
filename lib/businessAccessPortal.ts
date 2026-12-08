import 'server-only'
import { getAccountForAuthUser } from './accountAccess'
import {
  applicationColumns, businessIdentity, invitationCookie, isBusinessAccessAdmin, verifiedInvitation, type BusinessApplication,
} from './businessAccess'
import { escapePublicHtml as h, publicV5Response, publicV5Template } from './publicV5'
import { renderJourneyPanel } from './publicPagePanel'
import { accessForm, accessPortal } from './publicV5Journeys'
import { getSupabaseAdmin } from './supabase'

type Portal = 'access-review' | 'accept-invite' | 'activate-account' | 'business-access-admin'

const go = (next: string) => new Response(null, {
  status: 303, headers: { Location: next, 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
})
const lead = (text: string) => '<p class="portalLead">' + text + '</p>'
const link = (url: string, label: string) => '<a class="button light block" href="' + url + '">' + label + '</a>'
const facts = (rows: [string, string][]) => '<dl class="facts">' + rows.map(([key, value]) =>
  '<div class="fact"><dt>' + h(key) + '</dt><dd>' + h(value) + '</dd></div>').join('') + '</dl>'

const applicationFields = [
  '<div class="formField"><label for="business">Business name</label><input id="business" name="name" autocomplete="organization" required minlength="2" maxlength="200"></div>',
  '<div class="formField"><label for="business-url">Business website or public listing</label><input id="business-url" name="url" type="url" autocomplete="url" required maxlength="500"></div>',
  '<div class="formField"><label for="connection">How can we verify your connection?</label><textarea id="connection" name="connection" required minlength="10" maxlength="1000" rows="3"></textarea><p class="fieldHint">Describe your role and how we can verify it through a public business contact.</p></div>',
].join('')

function adminQueue(applications: BusinessApplication[]) {
  if (!applications.length) return lead('No business applications yet.')
  return applications.map(application => {
    const { id, state, business_name, business_url, connection, email, decision_note, invite_sent_at } = application
    const uid = '<input type="hidden" name="id" value="' + h(id) + '">'
    let controls = ''
    if (state === 'pending') {
      const note = 'review-' + h(id)
      controls = accessForm('approve', uid + '<div class="formField"><label for="' + note +
        '">Verification or decline notes</label><textarea id="' + note + '" name="note" required minlength="5" maxlength="1000"></textarea></div>',
      'Approve and send invitation').replace('</fieldset>', '<button class="button secondary block" type="submit" name="decision" value="decline">Decline</button></fieldset>')
    }
    if (state === 'approved') controls = accessForm('resend', uid, 'Send a fresh invitation')
    const rows: [string, string][] = [
      ['Email', email], ['Public listing', business_url], ['Connection', connection], ['Review status', state],
    ]
    if (decision_note) rows.push(['Review notes', decision_note])
    if (state === 'approved') rows.push(['Invitation', invite_sent_at ? 'Accepted by the mail provider' : 'Delivery unconfirmed'])
    return '<section class="formField"><h2>' + h(business_name) + '</h2>' + facts(rows) + controls + '</section>'
  }).join('')
}

export async function businessAccessPortal(page: Portal) {
  const template = page === 'business-access-admin' ? 'access-review' : page
  const html = await publicV5Template(template)
  const render = async (title: string, content: string, status = 200) =>
    publicV5Response(template, await renderJourneyPanel(accessPortal(html, title, content)), status)

  try {
    const { jar, user } = await businessIdentity()
    const token = jar.get(invitationCookie)?.value
    if (page === 'accept-invite' || page === 'activate-account') {
      if (page === 'accept-invite' && !token)
        return render('Accept an invitation', lead('Open your current invitation email. If the link has expired, ask Replova for a fresh invitation.') +
          '<p class="formError" id="invite-open-error" role="alert" hidden></p>' + link('/help#access', 'Open account help'))
      if (!user) return go('/signin?next=' + encodeURIComponent('/' + page))
      const application = await verifiedInvitation(user, token)
      if (!application) return render('Invitation unavailable', lead('This invitation has expired or was issued to a different verified email address.') +
        link('/help#access', 'Open account help'), 410)
      const name = application.business_name
      if (application.state === 'active')
        return render('Workspace access is active', facts([['Workspace', name]]) + link('/dashboard', 'Open your workspace'))
      const details = facts([['Workspace', name], ['Approved email', application.email], ['Access', 'Business owner']])
      if (page === 'accept-invite')
        return render('Join ' + h(name), lead('Replova approved your application for this business.') + details + accessForm('accept', '', 'Continue to activation'))
      return render('Activate your workspace', lead('Your approved workspace will use your verified account and existing password.') +
        details + accessForm('activate', '', 'Activate business access'))
    }

    if (!user?.email) return go('/signin?next=' + encodeURIComponent('/' + page))
    const admin = getSupabaseAdmin()
    if (page === 'business-access-admin') {
      if (!isBusinessAccessAdmin(user.email)) return render('Review access required', lead('Sign in with the approved business reviewer account.'), 403)
      const { data, error } = await admin.from('business_access_applications').select(applicationColumns)
        .order('submitted_at', { ascending: false }).limit(100).returns<BusinessApplication[]>()
      if (error) throw error
      return render('Business access reviews', lead('Verify each applicant through an independently listed business contact before approving access.') + adminQueue(data))
    }
    if (await getAccountForAuthUser(admin, user, { provision: false })) return go('/dashboard')
    const { data, error } = await admin.from('business_access_applications').select(applicationColumns)
      .eq('applicant_id', user.id).maybeSingle<BusinessApplication>()
    if (error) throw error
    if (!data) return render('Request business access', lead('Tell us about the business you’re authorized to manage.') +
      facts([['Verified email', user.email]]) + accessForm('apply', applicationFields, 'Submit business details'))
    const details = facts([['Business', data.business_name], ['Verified email', data.email]])
    if (data.state === 'declined') return render('Business access declined', lead('Contact support if you have new information about your connection to this business.') + details + link('/help#access', 'Get help with access'))
    if (data.state === 'approved') return render('Business access approved', lead(data.invite_sent_at
      ? 'Open the invitation sent to your verified email to activate your workspace.'
      : 'Your invitation delivery is unconfirmed. Contact support if the invitation does not arrive.') + details)
    return render('Business review pending', lead('Replova reviews your details and uses a public business contact to confirm your connection.') + details)
  } catch {
    return render('Business access is temporarily unavailable', lead('Try again in a moment.'), 503)
  }
}
