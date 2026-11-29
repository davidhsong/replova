export const authScreens = {
  login: ['Sign in to Replova', '/signin'],
  signup: ['Create an account', '/onboard'],
  verify: ['Verify your email', '/signin/verify'],
  forgot: ['Forgot password?', '/signin/forgot-password'],
  link: ['Sign in by email', '/signin/email-link'],
  recoverySent: ['Check your reset email', '/signin/reset-link-sent'],
  linkSent: ['Check your sign-in email', '/signin/sign-in-link-sent'],
  reset: ['Reset password', '/update-password'],
  change: ['Change password', '/update-password?mode=change'],
  updated: ['Password saved', '/signin/password-saved'],
  expired: ['This link is no longer valid', '/signin/expired'],
  needsReset: ['Request a password reset', '/update-password'],
} as const
export type AuthScreen = keyof typeof authScreens
export function authHref(screen: AuthScreen, next: string) {
  const path = authScreens[screen][1]
  return next === '/dashboard'
    ? path
    : path + (path.includes('?') ? '&' : '?') + 'next=' + encodeURIComponent(next)
}
