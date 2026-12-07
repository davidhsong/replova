# Replova Netlify route inventory

Source inventory from the full-app release branch. Each row is a route family. Bracketed segments represent runtime parameters. A route can appear under both its source file and its public rewrite. Framework-generated HEAD and OPTIONS are implicit where applicable.

| Comparison | Coverage |
| --- | --- |
| `865fe93` | All 157 app pages and handlers retained |
| `eaa3447` | All 160 app pages and handlers retained |
| `2152c2f` | All 164 app pages and handlers retained |

## Routing and public entry points

- Cloudflare-approved marketing markup is served for `/`, `/tour`, `/products/replova-tap`, `/products/replova-dot`, `/help`, `/feedback-preview`, and `/feedback-preview/received`. `/v5/*` assets are served locally. Cloudflare Worker-internal deployment paths are not public application paths.
- Public middleware destinations are `/`, `/tour`, `/products/replova-tap`, `/products/replova-dot`, `/signin`, `/onboard`, `/signin/verify`, `/access-review`, `/accept-invite`, `/activate-account`, `/signin/forgot-password`, `/signin/reset-link-sent`, `/update-password`, `/change-password`, `/signin/password-saved`, `/signin/expired`, `/account`, `/demo`, `/demo/details`, `/demo/confirmed`, `/demo/manage`, `/demo/cancelled`, `/help`, `/feedback-preview`, `/feedback-preview/received`, `/404`. `/signin/email-link` and `/signin/sign-in-link-sent` are handled by `/signin/[task]`.
- Auth aliases preserve internal `next`. Legacy `/*.html` and `/handoff-v5/{name}` aliases are defined in `next.config.ts`. `/contact` redirects to `/help`. Dashboard preview, Core, old AI and platform aliases go to Tour or Tap. The automotive alias goes to `/industries/auto-repair-quick-lube`. Unknown page paths return HTTP 404.
- Dashboard workspace views are explicitly enumerated in `next.config.ts`. Reviews, applicants, knowledge, agents, competitors, review requests and YouTube use the existing handlers where present. `/{device}/t/{placard}` reaches the same device-bound route as `/t/{placard}`.
- `/api/dashboard/connections/context` manages permissions, selected sources, imports and sync. Drive uses `/api/dashboard/connections/drive/callback`. Gmail `/api/connectors/gmail/[step]` accepts `open`, `choose`, or `share`. Citation inspector `/api/dashboard/evidence` enforces ownership and source revision and returns the original Google destination. Retrieval and answer streaming enter at `/api/dashboard/assistant`.
- Metadata and fixed assets include `/manifest.webmanifest`, `/robots.txt`, `/sitemap.xml`, `/apple-icon.png`, `/opengraph-image.png` and `/twitter-image.png`.

## Pages (61)

- `/auth/confirm`
- `/auth/link`
- `/careers/[slug]`
- `/careers`
- `/contact`
- `/dashboard-preview/frame`
- `/dashboard-preview`
- `/dashboard/agents/[agent]`
- `/dashboard/agents`
- `/dashboard/applicants`
- `/dashboard/assistant`
- `/dashboard/billing`
- `/dashboard/competitors`
- `/dashboard/corrective-actions`
- `/dashboard/devices`
- `/dashboard/dot`
- `/dashboard/feedback-demo`
- `/dashboard/feedback`
- `/dashboard/knowledge/[source]`
- `/dashboard/knowledge`
- `/dashboard`
- `/dashboard/playbook/demo`
- `/dashboard/playbook`
- `/dashboard/playbooks/[id]`
- `/dashboard/playbooks`
- `/dashboard/review-requests`
- `/dashboard/reviews/[id]`
- `/dashboard/reviews`
- `/dashboard/settings`
- `/dashboard/settings/providers`
- `/dashboard/tap`
- `/dashboard/team`
- `/dashboard/themes`
- `/dashboard/workflows`
- `/dashboard/youtube/automation`
- `/dashboard/youtube`
- `/dashboard/youtube/playlists/[playlistId]`
- `/dashboard/youtube/playlists`
- `/dashboard/youtube/replies`
- `/dashboard/youtube/videos/[videoId]`
- `/dashboard/youtube/videos`
- `/demo`
- `/device-setup/confirm`
- `/device-setup`
- `/device-setup/phone`
- `/industries/[slug]`
- `/onboard`
- `/onboard/workspace`
- `/`
- `/preview/feedback`
- `/privacy`
- `/products/replova-core`
- `/products/replova-dot`
- `/products/replova-tap`
- `/refunds`
- `/resources/customer-review-research`
- `/resources`
- `/signin/[task]`
- `/signin`
- `/terms`
- `/update-password`

## Non-API handlers (5)

| Path | Explicit methods |
| --- | --- |
| `/approved-site/[page]` | GET |
| `/auth/callback` | GET |
| `/handoff-v5/[page]` | GET |
| `/t/[placard]` | GET, POST |
| `/workspace-ui/[[...path]]` | GET |

## API handlers (99)

| Path | Explicit methods |
| --- | --- |
| `/api/account/delete` | POST |
| `/api/active-location` | POST |
| `/api/alerts/test` | POST |
| `/api/auth/confirm` | POST |
| `/api/auth/email-change` | POST |
| `/api/auth/google/callback` | GET |
| `/api/auth/google/disconnect` | DELETE |
| `/api/auth/google/locations` | GET |
| `/api/auth/google` | GET |
| `/api/auth/google/set-location` | POST |
| `/api/auth/google/status` | GET |
| `/api/auth/magic-link` | POST |
| `/api/auth/password/[action]` | POST |
| `/api/auth/session` | GET, DELETE, POST |
| `/api/auth/signup` | POST |
| `/api/auth/youtube/callback` | GET |
| `/api/auth/youtube/disconnect` | DELETE |
| `/api/auth/youtube` | GET |
| `/api/auth/youtube/status` | GET |
| `/api/billing-portal` | GET |
| `/api/business-access` | POST |
| `/api/careers/applications/[id]/resume` | GET |
| `/api/careers/applications/[id]` | PATCH |
| `/api/careers/apply` | POST |
| `/api/change-plan` | POST |
| `/api/checkout-success` | GET |
| `/api/competitors/auto-discover` | POST |
| `/api/competitors/comparison` | GET |
| `/api/competitors` | GET, POST, DELETE |
| `/api/competitors/search` | GET |
| `/api/connectors/gmail/[step]` | POST |
| `/api/create-checkout` | GET |
| `/api/cron/analyze-sentiment` | GET |
| `/api/cron/pilot-quarter` | GET |
| `/api/cron/pilot` | GET |
| `/api/cron/process-reply-queue` | GET |
| `/api/cron/sync-all-reviews` | GET |
| `/api/cron/sync-competitors` | GET |
| `/api/cron/update-scores` | GET |
| `/api/cron/weekly-digest` | GET |
| `/api/dashboard/assistant` | POST |
| `/api/dashboard/chat` | GET, DELETE, POST |
| `/api/dashboard/connections/context` | GET, POST |
| `/api/dashboard/connections/drive/callback` | GET |
| `/api/dashboard/connections/slack` | GET |
| `/api/dashboard/evidence` | GET |
| `/api/dashboard/feedback/export` | GET |
| `/api/dashboard/workspace` | GET, POST |
| `/api/demo/book` | GET, POST |
| `/api/demo/chat` | POST |
| `/api/demo/manage` | GET, POST |
| `/api/demo/receipt` | GET |
| `/api/feedback-demo/analyze` | POST |
| `/api/fetch-reviews` | POST |
| `/api/onboard/search-place` | GET |
| `/api/onboarding/workspace` | POST |
| `/api/playbook/demo/suggest` | POST |
| `/api/playbook` | GET, POST |
| `/api/playbook/suggest` | POST |
| `/api/post-reply` | POST |
| `/api/providers/stats` | GET |
| `/api/public/account-count` | GET |
| `/api/replies/approve` | POST |
| `/api/replies/generate` | POST |
| `/api/replies/regenerate-all` | POST |
| `/api/reports/monthly` | GET |
| `/api/restaurant` | GET |
| `/api/restaurants/create` | POST |
| `/api/review-requests/list` | GET |
| `/api/review-requests/send` | POST |
| `/api/review-requests/stats` | GET |
| `/api/review-requests/track` | GET |
| `/api/review-requests/upload` | POST |
| `/api/reviews/mark-replied` | POST |
| `/api/score/[restaurantId]` | GET |
| `/api/sentiment/analyze` | POST |
| `/api/settings` | GET, PATCH |
| `/api/sync-reviews` | POST |
| `/api/terms/accept` | POST |
| `/api/waitlist` | POST |
| `/api/webhooks/stripe` | POST |
| `/api/youtube/automation/consent` | GET, POST |
| `/api/youtube/automation/eligibility` | GET |
| `/api/youtube/automation/pause` | POST |
| `/api/youtube/automation/policy` | GET, PATCH |
| `/api/youtube/automation/run` | POST |
| `/api/youtube/automation/settings` | GET, PATCH |
| `/api/youtube/comments` | GET |
| `/api/youtube/comments/sync` | POST |
| `/api/youtube/drafts/generate-pending` | POST |
| `/api/youtube/knowledge-base/items/[id]` | PATCH, DELETE |
| `/api/youtube/knowledge-base/items` | POST |
| `/api/youtube/knowledge-base` | GET, PATCH |
| `/api/youtube/replies/generate` | POST |
| `/api/youtube/replies/publish` | POST |
| `/api/youtube/reply-queue/[id]/publish` | POST |
| `/api/youtube/reply-queue/[id]` | PATCH |
| `/api/youtube/reply-queue` | GET |
| `/api/youtube/studio` | GET, POST |
