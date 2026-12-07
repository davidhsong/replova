# Replova on Vercel

The existing Hobby project **replova** is connected to **davidhsong/replova**, with **main** as its production branch and automatic assignment of production domains enabled. Supabase project **replova-db** continues to hold production Auth and data.

## Cutover

1. Stage the production build with `vercel deploy --prod --skip-domain`. Check the exact deployment's signed-out routes and API boundaries with `vercel curl`. Before requesting a staged email sign-in link, add the exact deployment host with the pattern `https://<deployment-host>/auth/link\?next=**` under **Supabase → Authentication → URL Configuration → Redirect URLs**. Keep existing entries and the canonical Site URL.
2. Check the Supabase migration ledger and apply the release's required migrations before testing the signed-in dashboard against the production database. Versions 073 and 079 preserve the separate approval flow and verified public signup. 074 supports managed demo bookings. 075 adds Drive and Gmail context, 076 adds Slack, 077 adds Calendar and shared retrieval, and 078 adds prepared plans. The dashboard reads the Calendar delivery relationship even when Calendar is disabled. Verify the migrated relationship via PostgREST, then check that an owner's email link opens `/dashboard/assistant` on the staged hostname and that an NFC test visit renders.
3. Promote the verified deployment. Resolve the custom domain directly against Vercel and verify TLS and the public routes. Preserve the existing apex domain's Vercel 308 redirect to **www.replova.app**.
4. In Cloudflare DNS, keep the verified apex **A** record at **216.198.79.1**, DNS only. Set the **www CNAME** to **9c10b2bca071ce41.vercel-dns-017.com**, DNS only. This bypasses the existing Workers routes for `/v5/*`, `/__replova_homepage_v5*` and `/__replova_public_v5/*`. Retain those routes and their rewrite rules for rollback. Update only the web record and preserve mail and verification records.
5. After promotion, verify that Vercel lists zero native schedules before applying [the Supabase scheduler handoff](vercel-scheduler-handoff.sql). The three existing Supabase schedules remain active. Check both pg_cron runs and their pg_net responses through the canonical host. Avoid triggering paid model calls or test deliveries in production.
6. Fast-forward **main** to the approved release and confirm Git assigns the custom domain to a successful deployment. Keep the last verified Vercel release and Cloudflare proxy configuration available for rollback.

## Production gates

Use **Vercel → replova → Settings → Environment Variables → Production**. The canonical values for `NEXT_PUBLIC_BASE_URL` and `NEXT_PUBLIC_APP_URL` are `https://www.replova.app`. Keep existing Supabase, Google Business, YouTube, booking, and encryption credentials in their Production scope.

| Setting | Hobby self-test value |
| --- | --- |
| `REPLOVA_STRIPE_CATALOG_MODE` | `disabled` |
| `REPLOVA_MODEL_CALLS_ENABLED` | `false` |
| `PILOT_PROVIDER_LIVE`, `PILOT_PROVIDER_SIMULATION_ENABLED` | `false` |
| `CONTEXT_SLACK_ENABLED`, `CONTEXT_CALENDAR_ENABLED` | `false` |
| `CONTEXT_DRIVE_RELEASE`, `CONTEXT_GMAIL_RELEASE` | `disabled` |

Native Vercel Hobby schedules run at most once daily, within the configured hour. Supabase dispatches the four jobs that run more frequently and the five daily or weekly jobs at their configured UTC times. Saved evidence and other non-generative paths can run while model generation is disabled.

| Provider | Exact production URL under `https://www.replova.app` |
| --- | --- |
| Google Business OAuth | `/api/auth/google/callback` |
| Google YouTube OAuth | `/api/auth/youtube/callback` |
| Google Drive OAuth | `/api/dashboard/connections/drive/callback` |
| Google Calendar context OAuth | `/api/dashboard/connections/calendar/callback` |
| Slack OAuth | `/api/dashboard/connections/slack` |
| Gmail HTTP add-on | `/api/connectors/gmail/open`, `/api/connectors/gmail/choose`, `/api/connectors/gmail/share` |

The connector flags can stay disabled while credentials and review are pending. Never reuse staging credentials, encryption keys, identities or selected sources. Keep Gmail Marketplace distribution gated on Google approval. Existing Netlify staging OAuth endpoints can remain available until the provider configurations are moved.

## Next release

From the repository, with a clean working tree and the intended patch committed on a review branch:

```powershell
git fetch origin
git switch main
git merge --ff-only origin/main
git merge --ff-only <verified-release-branch>
git push origin main
```

If the browser smoke or dispatcher handoff fails after promotion, restore the prior production deployment in Vercel. If it used Vercel Cron Jobs, unschedule the six new Supabase jobs first. Restore Cloudflare's proxy for **www** if the previous public release requires the Worker. Retain the additive Supabase schema and existing credentials.
