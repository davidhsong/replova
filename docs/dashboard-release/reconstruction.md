# Dashboard reconstruction

The dashboard uses Replova's own teal navigation, warm action accent, typography and controls. The references supplied the workspace structure and interaction patterns. Measurements below describe the visible reference images in image pixels, including their own scaling. The capture dimensions and Replova dimensions are CSS pixels.

| Workspace | Observed reference geometry | Replova implementation |
| --- | --- | --- |
| Shell | The expanded rail in the 3296 px Command Center image spans x=278–771 across an application frame of about 2740 px. | The single navigation rail measures 228 px expanded and 58 px collapsed. Operations, tools, conversations, workspace context and account controls share one rail. The 52 px header remains fixed at the top of the scrolling workspace. A modal drawer provides the same destinations on mobile. [Harvey II navigation](https://help-harvey.vercel.app/release-notes/new-agents-page-and-simplified-navigation) |
| Ask Replova | In the 1848 px landing image, the composer spans roughly x=150–1698. The active view shows a right panel starting near x=1809 within a 2702 px screenshot. | A centered composer has a 780 px maximum, with scope controls, starter prompts, recent and pinned threads, and a history dialog. Active answers retain streaming, source inspection, progress and approval. [Harvey Threads](https://help-harvey.vercel.app/articles/working-on-complex-tasks-in-assistant) |
| Operational agents | Directory image shows three starred regions around 546 px wide, with roughly 36 px separating the regions. | Starred shortcuts appear above a searchable directory with actual execution types, approval requirements and last activity. Configuration, tool limits and run history use the existing authorized paths. [Harvey agent directory](https://help-harvey.vercel.app/release-notes/new-agents-page-and-simplified-navigation) |
| Business knowledge | Tattle's 1000 px knowledge image puts documents in the left two-thirds and status in the right third. | Category tabs, title search and status columns lead into the existing versioned record editor and approved source inspection. [Harvey Vault](https://help-harvey.vercel.app/articles/vault) · [Tattle knowledge base](https://get.tattleapp.com/images/feature-pages/ai-coach/knowledge-base.webp) |
| Feedback inbox | In the 1120 px feedback image, the inspector opens at about x=235, with a second division near x=555 between metadata and categories. | The desktop inspector preserves the list, original response and operational analysis in three regions when space permits. The phone opens a single record, and closing it restores the list position and focus. Existing filters, anonymous originals, theme corrections, evidence, review and export remain available. [Tattle feedback detail](https://cloud.headwayapp.co/changelogs_images/images/big/000/039/915-111d8beee4d02b12dc1ebaf3d8cf44092575a7bc.png) |
| Recurring issues | The 968 px Smart Insights image shows side-by-side access to a category breakdown and supporting reports. | Category volume sits beside distinct recurring patterns with separate links to original evidence. The pattern directory retains location, counts, frequency, dates, priority and investigation state. [Tattle Smart Insights](https://get.tattleapp.com/features/smart-insights/) |
| Corrective actions | The 1100 px Smart Insights image shows action copy beside compact status and performance measures. | The queue uses cards with a stage, assignee, execution method, due date and outcome, and opens the existing proposal, approval, task and monitoring history. [Tattle AI Coach](https://get.tattleapp.com/features/ai-coach/) · [Tattle action monitoring](https://get.tattleapp.com/images/feature-pages/smart-insights/smart-insights-benefit-3.webp) |
| Command Center | The 3296 px reference shows a full-width briefing above two main columns, with the column boundary around x=1744. | The briefing follows location and date scope. The 1.7:1 body pairs a satisfaction trend and category breakdown with prioritized work and activity. Outcome comparisons retain sample size and evidence. [Tattle location dashboard](https://get.tattleapp.com/features/single-location-dashboard/) · [Harvey Command Center screenshot](https://cdn.sanity.io/images/07s0r5r6/production/acf4a0772c068016f3d3312b1bf191a0e2727114-3296x1796.png) |
| Business Playbooks and Procedure Library | The 2850 px Library reference puts tabs above the search/filter toolbar and places the name in the widest column. | The library tabs connect the two existing procedure interfaces and their related review, task, plan and provider views. Existing route identities, saved versions, proposals and responsibilities remain usable. [Harvey Library screenshot](https://cdn.sanity.io/images/07s0r5r6/production/e4b98d359fbb7582f96bed7a1478a34f558acd2a-2850x1603.png) |
| Workflows | The Threads reference exposes progress alongside the record. The orchestration and intake pages show a directory leading to the execution record. | The directory can search workflow titles and switch to provider history. Run detail uses a timeline and a separate authorization and evidence panel. Existing trigger validation, versioned grants, approval and execution run through Replova's workflow service. [Harvey work orchestration](https://www.harvey.ai/platform/legal-work-orchestration) · [Harvey intake](https://www.harvey.ai/platform/intake) |
| Live devices, Team and Settings | No equivalent authenticated states were supplied for these Replova features. | Live devices places the directory first with supporting performance beside it. Team uses compact directory rows alongside customer mentions. Settings aligns the category list and panels with the shell. NFC, location assignments, user settings and their existing forms are retained. |
| Other authenticated routes | The references provide the shell and shared controls. | Billing, Reviews, Competitors, Applicants, Tap, Dot, YouTube, Feedback Demo, review detail and compatibility views use the shared navigation. Their specialized controls and data models retain the existing implementation. The route index and screenshots identify each exercised state. |

## Feedback counts and recurring patterns

The overview groups qualifying feedback by category and counts each concern once for that category. The inbox can include first-party responses, historical demo imports and rating-only responses, depending on scope. Recurring issue detection requires two distinct, analyzed first-party submissions about the same specific experience at one location. The matcher groups recognized experiences and otherwise groups identical normalized concern passages. The default windows also differ. The displayed totals of 13 concerns and 49 responses can coexist with zero qualifying patterns. The original records and private screenshots behind those totals were unavailable for confirmation. The recurring issue page now shows category concern volume and the detection criteria together. Existing detection and saved patterns remain authoritative.

## Reference and feature limits

The public material supports the layouts and workflows described above. Authenticated competitor-only states, private animation timelines and unpublished interaction details were unavailable. The linked agent screenshot returned 404. The public release notes supplied the corrected asset. Replova uses its own keyboard, dialog and transition behavior. The navigation width uses a 300 ms transition, with reduced-motion support. Expanded operation rows are 34 px tall with 2 px between them. Shared directory controls use a 34 px minimum height and the dashboard content gutter ranges from 16 to 32 px. The public material did not provide an authenticated settings or physical-device test environment.

Replova exposes its existing approved knowledge and location-scoped source controls. General assistant attachment upload, a generic agent builder, and arbitrary scheduling tools would require new backend capabilities. The directory exposes the actions, authorization and scheduling already supported by Replova.

## Captures and verification

The [route inventory](routes.md) documents the authenticated paths. The route evidence identifies the destination, heading, HTTP state, screenshots and accessibility checks for each fixture. The browser sample uses a disposable workspace and an isolated Responses API fixture. It exercises code, records and worker transitions with synthetic evidence. Physical NFC, real vendor dispatch, payment capture and actual managed-auth email delivery require their respective environments.



[Desktop overview](reconstruction-desktop.jpg) ? [Phone overview](reconstruction-phone.jpg) ? [All route captures](reconstruction-screenshots.zip) ? [Route results](reconstruction-routes.json) ? [Lifecycle record](reconstruction-lifecycle.json)

The isolated production build captured 39 dashboard states at six sizes. All 234 captures passed the overflow and browser error checks. The 78 desktop and phone accessibility scans passed. The device rehearsal covered correct and incorrect NFC handoffs, single-use setup, workspace isolation and customer attribution. The authenticated lifecycle covered Tap, analysis, issue investigation, cited evidence, approval, task creation and measured follow-up. A separate interaction pass verified starred agents, collapsed account controls, reopening and pinning saved conversations, mobile keyboard search and the procedure-library link. All 234 automated tests, lint, type checking and the schema audit passed.

| Dashboard state | Desktop capture in archive | Phone capture in archive |
| --- | --- | --- |
| `/` | `overview-1440.jpg` | `overview-390.jpg` |
| `agents` | `agents-1440.jpg` | `agents-390.jpg` |
| `agents/[agent]` | `agents-agent-1440.jpg` | `agents-agent-390.jpg` |
| `applicants` | `applicants-1440.jpg` | `applicants-390.jpg` |
| `assistant` | `assistant-1440.jpg` | `assistant-390.jpg` |
| `billing` | `billing-1440.jpg` | `billing-390.jpg` |
| `competitors` | `competitors-1440.jpg` | `competitors-390.jpg` |
| `corrective-actions` | `corrective-actions-1440.jpg` | `corrective-actions-390.jpg` |
| `devices` | `devices-1440.jpg` | `devices-390.jpg` |
| `dot` | `dot-1440.jpg` | `dot-390.jpg` |
| `feedback` | `feedback-1440.jpg` | `feedback-390.jpg` |
| `feedback-demo` | `feedback-demo-1440.jpg` | `feedback-demo-390.jpg` |
| `knowledge` | `knowledge-1440.jpg` | `knowledge-390.jpg` |
| `knowledge/[source]` | `knowledge-source-1440.jpg` | `knowledge-source-390.jpg` |
| `playbook` | `playbook-1440.jpg` | `playbook-390.jpg` |
| `playbook/demo` | `playbook-demo-1440.jpg` | `playbook-demo-390.jpg` |
| `playbooks` | `playbooks-1440.jpg` | `playbooks-390.jpg` |
| `playbooks/[id]` | `playbooks-id-1440.jpg` | `playbooks-id-390.jpg` |
| `review-requests` | `review-requests-1440.jpg` | `review-requests-390.jpg` |
| `reviews` | `reviews-1440.jpg` | `reviews-390.jpg` |
| `reviews/[id]` | `reviews-id-1440.jpg` | `reviews-id-390.jpg` |
| `settings` | `settings-1440.jpg` | `settings-390.jpg` |
| `settings/providers` | `settings-providers-1440.jpg` | `settings-providers-390.jpg` |
| `tap` | `tap-1440.jpg` | `tap-390.jpg` |
| `team` | `team-1440.jpg` | `team-390.jpg` |
| `themes` | `themes-1440.jpg` | `themes-390.jpg` |
| `workflows` | `workflows-1440.jpg` | `workflows-390.jpg` |
| `youtube` | `youtube-1440.jpg` | `youtube-390.jpg` |
| `youtube/automation` | `youtube-automation-1440.jpg` | `youtube-automation-390.jpg` |
| `youtube/playlists` | `youtube-playlists-1440.jpg` | `youtube-playlists-390.jpg` |
| `youtube/playlists/[playlistId]` | `youtube-playlists-playlistId-1440.jpg` | `youtube-playlists-playlistId-390.jpg` |
| `youtube/replies` | `youtube-replies-1440.jpg` | `youtube-replies-390.jpg` |
| `youtube/videos` | `youtube-videos-1440.jpg` | `youtube-videos-390.jpg` |
| `youtube/videos/[videoId]` | `youtube-videos-videoId-1440.jpg` | `youtube-videos-videoId-390.jpg` |
| `?legacy=1` | `overview-legacy-1-1440.jpg` | `overview-legacy-1-390.jpg` |
| `playbooks?legacy=1` | `playbooks-legacy-1-1440.jpg` | `playbooks-legacy-1-390.jpg` |
| `feedback?legacy=1` | `feedback-legacy-1-1440.jpg` | `feedback-legacy-1-390.jpg` |
| `playbook?view=tasks` | `playbook-view-tasks-1440.jpg` | `playbook-view-tasks-390.jpg` |
| `playbook?view=review` | `playbook-view-review-1440.jpg` | `playbook-view-review-390.jpg` |
