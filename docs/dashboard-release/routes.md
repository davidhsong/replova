# Dashboard routes and navigation

The current tree contains 34 dashboard page patterns and 91 API handler files. All 27 Phase 0 dashboard page patterns remain in the tree. The browser register records the destination, heading, HTTP response and viewport checks for each page.

| Dashboard route | Phase 0 | Entry |
| --- | --- | --- |
| `/dashboard/agents/[agent]` | Added | [Page](../../app/dashboard/agents/%5Bagent%5D/page.tsx) |
| `/dashboard/agents` | Added | [Page](../../app/dashboard/agents/page.tsx) |
| `/dashboard/applicants` | Retained | [Page](../../app/dashboard/applicants/page.tsx) |
| `/dashboard/assistant` | Retained | [Page](../../app/dashboard/assistant/page.tsx) |
| `/dashboard/billing` | Retained | [Page](../../app/dashboard/billing/page.tsx) |
| `/dashboard/competitors` | Retained | [Page](../../app/dashboard/competitors/page.tsx) |
| `/dashboard/corrective-actions` | Added | [Page](../../app/dashboard/corrective-actions/page.tsx) |
| `/dashboard/devices` | Retained | [Page](../../app/dashboard/devices/page.tsx) |
| `/dashboard/dot` | Retained | [Page](../../app/dashboard/dot/page.tsx) |
| `/dashboard/feedback-demo` | Retained | [Page](../../app/dashboard/feedback-demo/page.tsx) |
| `/dashboard/feedback` | Retained | [Page](../../app/dashboard/feedback/page.tsx) |
| `/dashboard/knowledge/[source]` | Added | [Page](../../app/dashboard/knowledge/%5Bsource%5D/page.tsx) |
| `/dashboard/knowledge` | Added | [Page](../../app/dashboard/knowledge/page.tsx) |
| `/dashboard` | Retained | [Page](../../app/dashboard/page.tsx) |
| `/dashboard/playbook/demo` | Retained | [Page](../../app/dashboard/playbook/demo/page.tsx) |
| `/dashboard/playbook` | Retained | [Page](../../app/dashboard/playbook/page.tsx) |
| `/dashboard/playbooks/[id]` | Retained | [Page](../../app/dashboard/playbooks/%5Bid%5D/page.tsx) |
| `/dashboard/playbooks` | Retained | [Page](../../app/dashboard/playbooks/page.tsx) |
| `/dashboard/review-requests` | Retained | [Page](../../app/dashboard/review-requests/page.tsx) |
| `/dashboard/reviews/[id]` | Added | [Page](../../app/dashboard/reviews/%5Bid%5D/page.tsx) |
| `/dashboard/reviews` | Retained | [Page](../../app/dashboard/reviews/page.tsx) |
| `/dashboard/settings` | Retained | [Page](../../app/dashboard/settings/page.tsx) |
| `/dashboard/settings/providers` | Retained | [Page](../../app/dashboard/settings/providers/page.tsx) |
| `/dashboard/tap` | Retained | [Page](../../app/dashboard/tap/page.tsx) |
| `/dashboard/team` | Retained | [Page](../../app/dashboard/team/page.tsx) |
| `/dashboard/themes` | Retained | [Page](../../app/dashboard/themes/page.tsx) |
| `/dashboard/workflows` | Added | [Page](../../app/dashboard/workflows/page.tsx) |
| `/dashboard/youtube/automation` | Retained | [Page](../../app/dashboard/youtube/automation/page.tsx) |
| `/dashboard/youtube` | Retained | [Page](../../app/dashboard/youtube/page.tsx) |
| `/dashboard/youtube/playlists/[playlistId]` | Retained | [Page](../../app/dashboard/youtube/playlists/%5BplaylistId%5D/page.tsx) |
| `/dashboard/youtube/playlists` | Retained | [Page](../../app/dashboard/youtube/playlists/page.tsx) |
| `/dashboard/youtube/replies` | Retained | [Page](../../app/dashboard/youtube/replies/page.tsx) |
| `/dashboard/youtube/videos/[videoId]` | Retained | [Page](../../app/dashboard/youtube/videos/%5BvideoId%5D/page.tsx) |
| `/dashboard/youtube/videos` | Retained | [Page](../../app/dashboard/youtube/videos/page.tsx) |

## Additional entry points

- `/dashboard?legacy=1` opens the original operational overview. A Google success return at `/dashboard?success=true` opens Review Center.
- `/dashboard/feedback?legacy=1` retains placement reporting. `/dashboard/playbooks?legacy=1` retains provider dispatch history. `/dashboard/playbook?view=tasks` and `?view=review` open the existing assignment and proposal queues.
- Conversation, issue, action, playbook version, grant and run IDs select records on their parent pages. Knowledge detail can resolve a procedure version or active role. YouTube detail routes require an owned channel.
- `/onboard/workspace` provisions a verified account. `/update-password`, `/auth/confirm`, `/auth/link`, `/auth/callback` and password or link sign-in cover recovery and existing-session handoffs.
- `/device-setup`, `/device-setup/phone` and `/device-setup/confirm` provide transfer, account authorization and placement confirmation. The customer URL `/t/[placard]` and its location-prefixed compatibility rewrite use the same encounter handler.

## Navigation

| Entry | Destinations |
| --- | --- |
| Primary workspace | Command Center, Feedback Inbox, Recurring Issues, Playbooks, Live Devices, Team, Ask Replova, Corrective Actions |
| Knowledge and automation | Business Knowledge, Operational Agents, Procedure Library, Workflows |
| Business tools and account | Review Center, eligible Competitors, Tap placements, recruiting-only Applicants, support, Settings and Billing |
| Product switcher | Replova Dot, Tap and AI. YouTube Studio has its own channel navigation. |
| Procedure administration | Proposed improvements, team tasks, role assignment and version history |
| Developer surfaces | Synthetic Feedback Demo, procedure demo and dashboard preview retain their existing access semantics |
| History | Assistant history dialog, agent run history, action timeline, source versions and provider history at their owning records |
| Notifications | Low-rating email alerts and weekly digest. The repository has no standalone notification inbox |

The sidebar's Ask Replova destination opens the persistent conversational workspace. The header button opens the contextual assistant alongside the current page. Business Playbooks exposes approved operating instructions and their use. Procedure Library is the existing editor for procedure versions, proposals and assigned tasks. The Workflows page links both to recurring-feedback grants and to pre-existing provider executions.

## API and integration entry points

This inventory includes public, callback, cron and authenticated handlers. HTTP methods describe the module exports. Effective authorization is enforced inside the handler and its shared guards.

| Handler | Methods | Source |
| --- | --- | --- |
| `/api/account/delete` | POST | [Handler](../../app/api/account/delete/route.ts) |
| `/api/active-location` | POST | [Handler](../../app/api/active-location/route.ts) |
| `/api/alerts/test` | POST | [Handler](../../app/api/alerts/test/route.ts) |
| `/api/auth/confirm` | POST | [Handler](../../app/api/auth/confirm/route.ts) |
| `/api/auth/email-change` | POST | [Handler](../../app/api/auth/email-change/route.ts) |
| `/api/auth/google/callback` | GET | [Handler](../../app/api/auth/google/callback/route.ts) |
| `/api/auth/google/disconnect` | DELETE | [Handler](../../app/api/auth/google/disconnect/route.ts) |
| `/api/auth/google/locations` | GET | [Handler](../../app/api/auth/google/locations/route.ts) |
| `/api/auth/google` | GET | [Handler](../../app/api/auth/google/route.ts) |
| `/api/auth/google/set-location` | POST | [Handler](../../app/api/auth/google/set-location/route.ts) |
| `/api/auth/google/status` | GET | [Handler](../../app/api/auth/google/status/route.ts) |
| `/api/auth/magic-link` | POST | [Handler](../../app/api/auth/magic-link/route.ts) |
| `/api/auth/password/[action]` | POST | [Handler](../../app/api/auth/password/%5Baction%5D/route.ts) |
| `/api/auth/session` | GET, POST | [Handler](../../app/api/auth/session/route.ts) |
| `/api/auth/signup` | POST | [Handler](../../app/api/auth/signup/route.ts) |
| `/api/auth/youtube/callback` | GET | [Handler](../../app/api/auth/youtube/callback/route.ts) |
| `/api/auth/youtube/disconnect` | DELETE | [Handler](../../app/api/auth/youtube/disconnect/route.ts) |
| `/api/auth/youtube` | GET | [Handler](../../app/api/auth/youtube/route.ts) |
| `/api/auth/youtube/status` | GET | [Handler](../../app/api/auth/youtube/status/route.ts) |
| `/api/billing-portal` | GET | [Handler](../../app/api/billing-portal/route.ts) |
| `/api/careers/applications/[id]/resume` | GET | [Handler](../../app/api/careers/applications/%5Bid%5D/resume/route.ts) |
| `/api/careers/applications/[id]` | PATCH | [Handler](../../app/api/careers/applications/%5Bid%5D/route.ts) |
| `/api/careers/apply` | POST | [Handler](../../app/api/careers/apply/route.ts) |
| `/api/change-plan` | POST | [Handler](../../app/api/change-plan/route.ts) |
| `/api/checkout-success` | GET | [Handler](../../app/api/checkout-success/route.ts) |
| `/api/competitors/auto-discover` | POST | [Handler](../../app/api/competitors/auto-discover/route.ts) |
| `/api/competitors/comparison` | GET | [Handler](../../app/api/competitors/comparison/route.ts) |
| `/api/competitors` | GET, POST, DELETE | [Handler](../../app/api/competitors/route.ts) |
| `/api/competitors/search` | GET | [Handler](../../app/api/competitors/search/route.ts) |
| `/api/create-checkout` | GET | [Handler](../../app/api/create-checkout/route.ts) |
| `/api/cron/analyze-sentiment` | GET | [Handler](../../app/api/cron/analyze-sentiment/route.ts) |
| `/api/cron/pilot` | GET | [Handler](../../app/api/cron/pilot/route.ts) |
| `/api/cron/pilot-quarter` | GET | [Handler](../../app/api/cron/pilot-quarter/route.ts) |
| `/api/cron/process-reply-queue` | GET | [Handler](../../app/api/cron/process-reply-queue/route.ts) |
| `/api/cron/sync-all-reviews` | GET | [Handler](../../app/api/cron/sync-all-reviews/route.ts) |
| `/api/cron/sync-competitors` | GET | [Handler](../../app/api/cron/sync-competitors/route.ts) |
| `/api/cron/update-scores` | GET | [Handler](../../app/api/cron/update-scores/route.ts) |
| `/api/cron/weekly-digest` | GET | [Handler](../../app/api/cron/weekly-digest/route.ts) |
| `/api/dashboard/assistant` | POST | [Handler](../../app/api/dashboard/assistant/route.ts) |
| `/api/dashboard/chat` | GET, DELETE, POST | [Handler](../../app/api/dashboard/chat/route.ts) |
| `/api/dashboard/evidence` | GET | [Handler](../../app/api/dashboard/evidence/route.ts) |
| `/api/dashboard/feedback/export` | GET | [Handler](../../app/api/dashboard/feedback/export/route.ts) |
| `/api/demo/book` | GET, POST | [Handler](../../app/api/demo/book/route.ts) |
| `/api/demo/chat` | POST | [Handler](../../app/api/demo/chat/route.ts) |
| `/api/feedback-demo/analyze` | POST | [Handler](../../app/api/feedback-demo/analyze/route.ts) |
| `/api/fetch-reviews` | POST | [Handler](../../app/api/fetch-reviews/route.ts) |
| `/api/onboard/search-place` | GET | [Handler](../../app/api/onboard/search-place/route.ts) |
| `/api/onboarding/workspace` | POST | [Handler](../../app/api/onboarding/workspace/route.ts) |
| `/api/playbook/demo/suggest` | POST | [Handler](../../app/api/playbook/demo/suggest/route.ts) |
| `/api/playbook` | GET, POST | [Handler](../../app/api/playbook/route.ts) |
| `/api/playbook/suggest` | POST | [Handler](../../app/api/playbook/suggest/route.ts) |
| `/api/post-reply` | POST | [Handler](../../app/api/post-reply/route.ts) |
| `/api/providers/stats` | GET | [Handler](../../app/api/providers/stats/route.ts) |
| `/api/public/account-count` | GET | [Handler](../../app/api/public/account-count/route.ts) |
| `/api/replies/approve` | POST | [Handler](../../app/api/replies/approve/route.ts) |
| `/api/replies/generate` | POST | [Handler](../../app/api/replies/generate/route.ts) |
| `/api/replies/regenerate-all` | POST | [Handler](../../app/api/replies/regenerate-all/route.ts) |
| `/api/reports/monthly` | GET | [Handler](../../app/api/reports/monthly/route.ts) |
| `/api/restaurant` | GET | [Handler](../../app/api/restaurant/route.ts) |
| `/api/restaurants/create` | POST | [Handler](../../app/api/restaurants/create/route.ts) |
| `/api/review-requests/list` | GET | [Handler](../../app/api/review-requests/list/route.ts) |
| `/api/review-requests/send` | POST | [Handler](../../app/api/review-requests/send/route.ts) |
| `/api/review-requests/stats` | GET | [Handler](../../app/api/review-requests/stats/route.ts) |
| `/api/review-requests/track` | GET | [Handler](../../app/api/review-requests/track/route.ts) |
| `/api/review-requests/upload` | POST | [Handler](../../app/api/review-requests/upload/route.ts) |
| `/api/reviews/mark-replied` | POST | [Handler](../../app/api/reviews/mark-replied/route.ts) |
| `/api/score/[restaurantId]` | GET | [Handler](../../app/api/score/%5BrestaurantId%5D/route.ts) |
| `/api/sentiment/analyze` | POST | [Handler](../../app/api/sentiment/analyze/route.ts) |
| `/api/settings` | GET, PATCH | [Handler](../../app/api/settings/route.ts) |
| `/api/sync-reviews` | POST | [Handler](../../app/api/sync-reviews/route.ts) |
| `/api/terms/accept` | POST | [Handler](../../app/api/terms/accept/route.ts) |
| `/api/waitlist` | POST | [Handler](../../app/api/waitlist/route.ts) |
| `/api/webhooks/stripe` | POST | [Handler](../../app/api/webhooks/stripe/route.ts) |
| `/api/youtube/automation/consent` | GET, POST | [Handler](../../app/api/youtube/automation/consent/route.ts) |
| `/api/youtube/automation/eligibility` | GET | [Handler](../../app/api/youtube/automation/eligibility/route.ts) |
| `/api/youtube/automation/pause` | POST | [Handler](../../app/api/youtube/automation/pause/route.ts) |
| `/api/youtube/automation/policy` | GET, PATCH | [Handler](../../app/api/youtube/automation/policy/route.ts) |
| `/api/youtube/automation/run` | POST | [Handler](../../app/api/youtube/automation/run/route.ts) |
| `/api/youtube/automation/settings` | GET, PATCH | [Handler](../../app/api/youtube/automation/settings/route.ts) |
| `/api/youtube/comments` | GET | [Handler](../../app/api/youtube/comments/route.ts) |
| `/api/youtube/comments/sync` | POST | [Handler](../../app/api/youtube/comments/sync/route.ts) |
| `/api/youtube/drafts/generate-pending` | POST | [Handler](../../app/api/youtube/drafts/generate-pending/route.ts) |
| `/api/youtube/knowledge-base/items/[id]` | PATCH, DELETE | [Handler](../../app/api/youtube/knowledge-base/items/%5Bid%5D/route.ts) |
| `/api/youtube/knowledge-base/items` | POST | [Handler](../../app/api/youtube/knowledge-base/items/route.ts) |
| `/api/youtube/knowledge-base` | GET, PATCH | [Handler](../../app/api/youtube/knowledge-base/route.ts) |
| `/api/youtube/replies/generate` | POST | [Handler](../../app/api/youtube/replies/generate/route.ts) |
| `/api/youtube/replies/publish` | POST | [Handler](../../app/api/youtube/replies/publish/route.ts) |
| `/api/youtube/reply-queue/[id]/publish` | POST | [Handler](../../app/api/youtube/reply-queue/%5Bid%5D/publish/route.ts) |
| `/api/youtube/reply-queue/[id]` | PATCH | [Handler](../../app/api/youtube/reply-queue/%5Bid%5D/route.ts) |
| `/api/youtube/reply-queue` | GET | [Handler](../../app/api/youtube/reply-queue/route.ts) |
| `/api/youtube/studio` | GET, POST | [Handler](../../app/api/youtube/studio/route.ts) |
