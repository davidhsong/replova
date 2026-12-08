import { publicV5Routes, type PublicV5Page } from './publicV5Routes'
import { escapePublicHtml } from './publicV5'

const field = (id: string, label: string, type: string, autocomplete: string) =>
  '<div class="formField"><label for="' + id + '">' + label + '</label><div class="inputWrap"><input id="' + id + '" type="' + type + '" autocomplete="' + autocomplete + '" required>' +
  (type === 'password' ? '<button type="button" class="showPass" data-show="' + id + '" aria-pressed="false" aria-label="Show ' + label.toLowerCase() + '">Show</button>' : '') + '</div></div>'

const email = field('work-email', 'Email address', 'email', 'username')
const submit = (label: string) => '<p class="formError" role="alert" hidden></p><button class="button light block" type="submit">' + label + '</button>'
const panelSubmit = (label: string) =>
  '</fieldset><div class="account-action"><p class="formError" role="alert" hidden></p><button class="demo-button capsule-action" type="submit" disabled>' + label + '</button></div>'
const form = (flow: string, fields: string, label: string) =>
  '<form data-flow="' + flow + '" novalidate><fieldset disabled>' + fields +
  (flow === 'signup'
    ? panelSubmit(label)
    : submit(label) + '</fieldset>') + '</form>'
const lead = (text: string) => '<p class="portalLead">' + text + '</p>'
const link = (href: string, text: string) => '<a class="button light block" href="' + href + '">' + text + '</a>'
const body = (html: string, heading: string, content: string) =>
  html.replace(/(<h1 id="pageTitle">)[^<]*(<\/h1>)[\s\S]*?(?=<\/div>(?:<div class="cardFoot"|<\/section>))/, (_, open, close) => open + heading + close + content)

export function accessPortal(html: string, heading: string, content: string) {
  return body(html, heading, content)
    .replace(/<noscript>[\s\S]*?<\/noscript>|<div class="(?:cardFoot|previewNote)">[\s\S]*?<\/div>/g, '')
}

export function accessForm(action: string, fields: string, label: string) {
  return form('business-access', '<input type="hidden" name="action" value="' + action + '">' + fields, label)
}

export function liveJourneys(
  page: PublicV5Page,
  html: string,
  options: { userEmail?: string; purpose?: string | null; sent?: boolean; saved?: boolean } = {},
) {
  if (page === 'feedback' || page === 'feedback-received') return html
  html = html.replace(/<div class="previewNote">[\s\S]*?<\/div>/g, '')
    .replace(/<noscript>[\s\S]*?<\/noscript>/g, '')
  switch (page) {
    case 'signin':
      return html.replace('Open the workspace for your verified business.', 'Open your Replova workspace.')
        .replace(' value="alex@cedarvale.example" autocomplete="off"', ' autocomplete="username"')
        .replace(' value="Cedarvale-sample-42" autocomplete="off" spellcheck="false" required readonly', ' autocomplete="current-password" required')
        .replaceAll('Sample password', 'Password').replaceAll('Show sample password', 'Show password')
        .replace('<p class="formError" role="alert" hidden></p><button class="button light block" type="submit">Sign in to sample workspace</button></fieldset>',
          panelSubmit('Sign in'))
        .replace('Forgot password?</a>', 'Forgot password?</a> · <a class="textLink" href="/signin/email-link">Sign in by email</a>')
    case 'create-account': {
      const fields = email + field('new-password', 'Password', 'password', 'new-password') +
        field('confirm-password', 'Confirm password', 'password', 'new-password')
      return html.replace('Create a business account', 'Create an account')
        .replace(/<p class="portalLead">[\s\S]*?<\/p><form[\s\S]*?<\/form>/,
          lead('Verify your email to open your Replova workspace.') + form('signup', fields, 'Continue to email verification'))
    }
    case 'verify-email':
      return body(html.replace('Edit application', 'Back to account creation'), 'Verify your email',
        lead(options.sent
          ? 'Check your inbox and open the confirmation link to verify your email.'
          : 'Enter your email address to request a new confirmation link.') +
        form('resend', email, 'Resend verification email'))
    case 'forgot-password':
      return html.replace(' value="alex@cedarvale.example" autocomplete="off"', ' autocomplete="username"')
        .replace('<p class="formError" role="alert" hidden></p><button class="button light block" type="submit">Preview reset email</button></fieldset>',
          panelSubmit('Send reset link'))
    case 'reset-email':
      return body(html, 'Check your inbox',
        lead(options.sent
          ? 'If your email is eligible, you’ll receive a link to choose a new password.'
          : 'Request a password reset to get a new recovery link.') +
        (options.sent ? '' : link(publicV5Routes['forgot-password'], 'Request a reset link')))
    case 'change-password':
    case 'reset-password':
      return html.replace('Set a new password using the sample recovery link.', 'Choose a new password for your Replova account.')
        .replaceAll(' sample password', ' password')
        .replace(/<button[^>]*data-fill-password[^>]*>[\s\S]*?<\/button>/, '')
        .replace(/<p class="fieldHint" id="new-password-hint">[\s\S]*?<\/p>/, '')
        .replace(' minlength="12" aria-describedby="new-password-hint"', '')
        .replace(/(id="(?:new|confirm|current)-password" type="password") value="[^"]*" autocomplete="off"/g,
          (tag, input: string) => input + (tag.includes('current-password') ? ' autocomplete="current-password"' : ' autocomplete="new-password"'))
        .replace(' required readonly>', ' required>')
    case 'password-updated':
      return body(html, options.saved ? 'Password updated' : 'Account security',
        lead(options.saved ? 'Your new password is ready to use.' : 'Sign in to manage your account or request a password reset.') +
        link(options.userEmail ? '/account' : '/signin', options.userEmail ? 'Return to account' : 'Return to sign in'))
    case 'expired-link': {
      const invite = options.purpose === 'invite'
      const verify = options.purpose === 'verify'
      const recovery = options.purpose === 'reset' || options.purpose === 'recover'
      return body(html, 'This link is no longer valid', lead(invite
        ? 'Ask the person who invited you to confirm your access, or contact Replova support.'
        : 'Request a fresh link to continue.') + link(
        invite ? '/help#access' : verify ? '/signin/verify' : recovery ? '/signin/forgot-password' : '/signin/email-link',
        invite ? 'Open account help' : verify ? 'Request a verification email' : recovery ? 'Request a reset link' : 'Request a sign-in link',
      ))
    }
    case 'account':
      return html.replace('Your sample workspace', 'Your Replova account')
        .replace('Cedar &amp; Vale', escapePublicHtml(options.userEmail ?? ''))
        .replace('href="/tour"', 'href="/dashboard"')
        .replace('Open dashboard tour', 'Open your dashboard')
        .replace('Follow feedback through to a fix.', 'Open your workspace and recent activity.')
        .replace('Update your sample sign-in details.', 'Update your sign-in details.')
        .replace('<a class="textLink" href="/signin">Leave sample workspace</a>', form('signout', '', 'Sign out'))
    case 'help':
      return html.replace('Apply as an owner or authorized manager.', 'Create an account and verify your email.')
        .replace('Team invitation', 'Business invitation')
        .replace('Preview how a teammate joins an approved business.', 'Get help if a business invitation is missing or expired.')
        .replace('href="/accept-invite"', 'href="mailto:support@replova.app"')
        .replace('Review, reschedule, or cancel a sample booking.', 'Open the management link in your booking email.')
    default:
      return html
  }
}
