# Public v5 staging acceptance

## Business access

Applicants create and verify a Supabase account, then enter a business name, public website or listing, and how to independently verify their role. An unapproved account can reach its application, invitation and account-recovery pages. Application and database authorization exclude it from the workspace and its data.

In `/business-access-admin`, the founder reviews the listing, verifies the applicant through a separately listed business contact, and records the evidence or reason for declining. Approval emails a seven-day invitation to the application’s verified email. Use **Send a fresh invitation** to replace a missing or expired link. A fresh invitation revokes the previous link. Supabase verifies the signed-in identity and PostgreSQL provisions the approved workspace in the same transaction as activation. Repeating the invitation after activation opens the same workspace. Existing authorized accounts retain access.

## Demo booking

The reservation holds its slot while Google Calendar confirms the event. The organizer calendar sends its standard event updates and Replova sends a separate Zoho email containing the booking’s management link. The booking page distinguishes provider-confirmed calendar state from email status.

Opening the management link authorizes that booking. Rescheduling holds the replacement until the original event has been updated and releases the old slot at that point. Cancelling deletes the original event and releases the slot. If a competing reservation takes the replacement, the existing booking remains. A repeated action converges on the recorded event and booking state. If mail delivery is ambiguous after SMTP data, the page reports it as unconfirmed and does not automatically resend. Definite non-delivery can be retried from the management page.

## Staging settings

Set the following under **Vercel → replova-staging → Settings → Environment Variables**, in the Production environment of the dedicated staging project. Apply changes with a new staging deployment.

| Setting | Value |
| --- | --- |
| `BUSINESS_ACCESS_ADMIN_EMAIL` | Verified reviewer inbox. Staging uses the founder’s connected Gmail plus alias. |
| `DEMO_BOOKING_TOKEN_SECRET` | Stable server-only random signing secret. Generated in the staging project. |
| `ZOHO_SMTP_USER`, `ZOHO_SMTP_PASSWORD`, `DEMO_FROM_EMAIL` | Staging sender mailbox, app password, and authorized sender or alias. These send application invitations and booking management notices. |
| `ZOHO_SMTP_HOST`, `ZOHO_SMTP_PORT` | Override if the staging Zoho account differs from `smtppro.zoho.com` and `465`. Copy the values from the mailbox’s server configuration. |
| `DEMO_CALENDAR_ID` | Dedicated test calendar ID from **Calendar settings → Integrate calendar**. |
| `DEMO_CALENDAR_CLIENT_ID`, `DEMO_CALENDAR_CLIENT_SECRET`, `DEMO_CALENDAR_REFRESH_TOKEN` | Server-only OAuth client credentials and an offline grant for `https://www.googleapis.com/auth/calendar.events`. Use a test identity with permission to make changes to events on the dedicated calendar. Enable Google Calendar API for the OAuth client’s Google Cloud project. |
| `DEMO_MEETING_URL` | Optional HTTPS Google Meet link. |

In **Supabase → replova-staging → Authentication**, email confirmation and SMTP through Resend are enabled. Auth SMTP settings are managed there, separately from Zoho. The staging URL configuration includes `https://replova-staging.vercel.app/auth/callback` and `https://replova-staging.vercel.app/auth/confirm`. Test accounts need passwords of at least 15 characters under the current staging policy. The Auth SMTP password is masked by Supabase and can be verified by actual receipt.

## Acceptance

Run the business approval scenario using controlled inbox aliases. Check pending and declined attempts against the dashboard and data endpoints. Approve through the admin page, read the actual invitation, and verify the resulting workspace name. Check an expired invite and apply the valid invitation twice.

For bookings, compare the v5 page, the same Google Calendar event ID, and the Zoho notice after create, move and cancel. Exercise a duplicate request and a time that becomes unavailable after selection. Verify which slot is available after each transition. Keep all test bookings on the dedicated calendar.
