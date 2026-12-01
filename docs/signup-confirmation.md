# Signup confirmation

Set **Authentication → Email Templates → Confirm signup** to the contents of
[`supabase/confirmation-email.html`](../supabase/confirmation-email.html). In
**Authentication → URL Configuration → Redirect URLs**, add the exact
`https://www.replova.app/auth/confirm` and `https://replova.app/auth/confirm` URLs
for production. Add `<staging-origin>/auth/confirm` for signed-in staging and
`http://localhost:3000/auth/confirm` for local development when applicable.
Keep the existing callback URLs for recovery and previously issued links.

Signup and resend supply the trusted environment-specific RedirectTo URL. The
template uses a fragment so the credential stays out of page requests and
referrers. The confirmation page clears it before starting verification.
