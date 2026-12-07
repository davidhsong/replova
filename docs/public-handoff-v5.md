# Replova public v5 release candidate

Reference source `ffc63600a24d1333fb9de1089f5bd2d45ff08360`. The shipped HTML is in `public-v5/` and its runtime assets are in `public/v5/`. Next serves the mapped documents without the authenticated or legacy marketing layouts. The ZIP’s extracted reference is the independent comparison target.

| Reference | Candidate | Integration |
| --- | --- | --- |
| index.html | `/` | Supplied marketing page |
| dashboard.html | `/tour` | Supplied public examples, including stage and evidence hashes |
| tap.html | `/products/replova-tap` | Supplied product page |
| dot.html | `/products/replova-dot` | Supplied product page |
| signin.html | `/signin` | Supabase password sign-in and link to existing email-link sign-in |
| create-account.html | `/onboard` | Existing managed signup and verified workspace provisioning |
| verify-email.html | `/signin/verify` | Managed verification and resend |
| access-review.html | `/access-review` | Directs to support. The repository has no business application or review service. |
| accept-invite.html | `/accept-invite` | Unavailable state. The repository has no user invitation service. |
| activate-account.html | `/activate-account` | Unavailable state. The repository has no invited membership activation service. |
| forgot-password.html | `/signin/forgot-password` | Managed recovery request |
| reset-email.html | `/signin/reset-link-sent` | Non-enumerating notice after the recovery request |
| reset-password.html | `/update-password` | Provider-verified recovery bound to the active session |
| change-password.html | `/change-password` | Authenticated password change |
| password-updated.html | `/signin/password-saved` | Confirmation after Supabase accepts the change |
| expired-link.html | `/signin/expired` and existing callback error URL | Purpose-specific recovery |
| account.html | `/account` | Verified identity, sign-out and protected dashboard link |
| book-demo.html | `/demo` | Live availability, time zone and time format |
| demo-details.html | `/demo/details` | Existing reservation and invitation service |
| demo-confirmed.html | `/demo/confirmed` | Private server-verified reservation receipt |
| manage-demo.html | `/demo/manage` | Existing reply-to-invitation/support workflow. The scheduler has no authorized self-service management endpoint. |
| demo-cancelled.html | `/demo/cancelled` | Support instructions. There is no cancellation response from the existing scheduler. |
| help.html | `/help` | Live account, support and demo destinations |
| feedback.html | `/t/[placard]` and `/feedback-preview` | Script-free device-bound submission and separate labeled preview |
| feedback-received.html | result at `/t/[placard]` and `/feedback-preview/received` | Device receipt follows successful server write. Preview remains illustrative. |
| 404.html | Unknown public URL | HTTP 404 |

The existing `/dashboard`, `/auth/callback`, `/auth/confirm`, `/auth/link`, device URLs, protected onboarding, careers, industries, resources and policy destinations retain their operational responsibilities. Old public product and tour bookmarks redirect to their mapped destinations.

## Release status

Production promotion is pending. The active production deployment is `dpl_CGa75J7QXgWwRm1MBY65Sub3qoC6` at `https://replova-qk6pw790t-davidhsongg-7397s-projects.vercel.app`. The live domain is `https://www.replova.app`. The baseline repository commit is `865fe93723ceaf4cee3634e0b725113d903ceaf6`.

The acceptance gates still require an independent business review and invitation/membership integration, an authorized reservation-change and cancellation integration, and a staging mailbox/calendar that can receive the verification, recovery and calendar messages. The existing staging configuration does not provide demo SMTP credentials.

## Verification

- The supplied verifier checked all 75 reference files and rebuilt 26 HTML pages plus the shared stylesheet byte-for-byte under Linux. The native Windows rebuild hashed the generated stylesheet before line-ending normalization.
- The browser comparison used the unchanged reference server and the candidate separately. It captured 26 desktop and 26 phone pairs, checked widths 320, 375, 390, 640, 760, 768, 1024, and 1440 and observed no document overflow. Settled home, Tap, Dot, 404, tour, desktop products menu, selected connector and enlarged viewer comparisons matched exactly. The mobile menu and alternate tour view had small motion-sensitive differences during the captures. The account and scheduling states differ where live controls, copy, credentials, dates, or access change.
- The independent browser interaction run passed desktop and mobile menus, keyboard focus restoration, interrupted tour crossfades, selected screenshot links, viewer zoom, Escape, Back and reduced motion on both servers.
- Against isolated staging Supabase, synthetic fixtures passed invalid and valid sign-in, managed verification using a provider-generated token, workspace provisioning, sign-out, password mismatch and change, one-time recovery, script-free device feedback and duplicate submission. The fixtures also passed live demo availability, exclusion of a held slot, timezone and clock controls, and the missing SMTP error path. The mailbox was outside this rehearsal, and no customer received a test message.
