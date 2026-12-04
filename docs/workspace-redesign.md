# Replova workspace redesign

## Visual audit

At 1440 pixels, the public reference used a 72-pixel header and a 72-pixel headline, with the introduction and conversion action beside the headline. At 390 pixels the introduction stacked below a 48-pixel headline. Large product views occupied more space than supporting copy. In the supplied workspace views the navigation stayed dark while individual charts and contextual panels used white surfaces, light rules and small, quiet controls.

For Replova, use its existing mark, navy gradient, editorial headings, licensed local fonts and authentic hardware photography. Place the real sample workspace directly below the opening copy. Group marketing navigation by visitor intent. Use a persistent dark rail, scoped date and location filters and expandable evidence in the application.

## Repository audit

| Area | Existing implementation and redesign boundary |
| --- | --- |
| Marketing | Home, seven industry routes, Dot, Tap, Core, resources and research, careers, policy pages, demo booking and account entry. Shared header and footer already implement booking attribution and keyboard menus. |
| Analytics | The overview, feedback inbox, themes, playbooks, team and devices share location and date scope. RPCs compute metrics from customer responses. Evidence links retain the active scope. The public preview renders the same overview with synthetic records. |
| Business context | The procedure library supports roles, versions, proposed changes, approvals and tasks. Team records and scoped feedback are available to workspace chat. External roster and scheduling connectors are roadmap items. |
| AI and workflow | The shared Responses client powers analysis, scoped questions and procedure suggestions. Pilot runs record provider activity, approvals, evidence and verification. Use persisted run events for the investigation timeline. |
| Devices | Preserve physical device setup, assignment, phone handoff, revocation, per-location analysis allowances and script-free encounter submission. |
| Access | Supabase sessions, workspace ownership, active subscriptions, plan limits and recruiting allowlists are enforced on the server. The migrations define RLS and RPC permissions. |
| Other workspace tools | Retain reviews, competitors, review requests, billing, Google Business, provider settings, recruiting and owner-scoped YouTube tools. The existing YouTube isolation tests explicitly require account ownership. Scheduled jobs, notification delivery and API contracts are preserved. |
| Test facilities | Unit and SQL tests, an isolated PostgreSQL/PostgREST browser rehearsal and a public sample workspace allow local validation. Hosted staging tests require separate credentials. |

The starting workspace used small text, cool tinted cards, a three-column layout and hidden page headings. Public pages used a different font stack and several competing global heading rules. There is no general cross-record search index, persistent conversation archive, agent marketplace or notifications inbox. Navigation should expose supported destinations and distinguish available functionality from planned integrations.

## Implementation

The homepage leads with a working demonstration of the Command Center. Its six product selections use Replova hardware photographs and captures from a locally populated workspace. The public header exposes Products, Solutions, Resources and Company. Industry links retain booking attribution. Visitors can reach signup, sign-in, demo booking, the public guides and policy pages.

The workspace shares persistent navigation, a compact mobile drawer, Newsreader display type and the existing Inter font. The Command Center links recurring concerns to the filtered inbox. Ask Replova uses the existing scoped chat endpoint. The procedure library retains its draft, active and versioned states. Evidence panels show the original submissions and recorded provider activity.

| Implementation area | Primary files |
| --- | --- |
| Tokens and type | `app/design-system.css`, `components/brand/EditorialTitle.tsx`, `app/dashboard/dashboard-typography.css`, `public/fonts/Newsreader-LICENSE.txt` |
| Public experience | `app/page.tsx`, `app/editorial-home.css`, `components/MarketingChrome.tsx`, `components/marketing/ProductShowcase.tsx`, `components/marketing/HomeStories.tsx`, `public/workspace-showcase/` |
| Navigation and scoped conversations | `app/dashboard/DashboardSidebar.tsx`, `components/dashboard/shell/WorkspaceFrame.tsx`, `components/dashboard/shell/WorkspaceSearch.tsx`, `app/dashboard/assistant/page.tsx`, `components/marketing/DemoChat.tsx` |
| Operational views | `components/dashboard/workspace/`, `app/dashboard/playbooks/[id]/`, `app/dashboard/playbook/`, `app/dashboard/settings/` |

The redesigned routes include `/`, `/dashboard`, `/dashboard/assistant`, `/dashboard/feedback`, `/dashboard/themes`, `/dashboard/playbook`, `/dashboard/playbooks`, `/dashboard/playbooks?legacy=1`, `/dashboard/playbooks/[id]` and `/dashboard/devices`. Settings, billing, team and review management use the shared authenticated shell. The public header and footer also serve the existing marketing routes.

The palette finds workspace pages and authorized locations, and hands a text search to the scoped feedback inbox. Searching the contents of every workflow, procedure and past conversation would require a permissions-aware index. Conversation history lasts for the existing chat session. The interface makes no claims about unimplemented roster or scheduling integrations, new agents or enterprise certifications.

## Rendered evidence

The public hero and production workspace share the same overview component. All screenshot records are synthetic. Captures include 1920 × 1080, 1440 × 900, 1280 × 800, 1024 × 768, 768 × 1024 and 390 × 844.

| View | Desktop | Phone |
| --- | --- | --- |
| Full homepage | [Desktop](workspace-redesign/homepage-full-1440.jpg) | [Phone](workspace-redesign/homepage-full-390.jpg) |
| Navigation | [Products](workspace-redesign/navigation-products.jpg) · [Solutions](workspace-redesign/navigation-solutions.jpg) · [Resources](workspace-redesign/navigation-resources.jpg) · [Company](workspace-redesign/navigation-company.jpg) | [Public drawer](workspace-redesign/navigation-mobile.jpg) · [Workspace drawer](workspace-redesign/mobile-navigation.jpg) |
| Command Center | [Desktop](workspace-redesign/command-center-1440.jpg) | [Phone](workspace-redesign/command-center-390.jpg) |
| Ask Replova | [Composer](workspace-redesign/conversation-1440.jpg) · [Answer](workspace-redesign/conversation-answer-1440.jpg) | [Phone](workspace-redesign/conversation-390.jpg) |
| Feedback inbox | [Desktop](workspace-redesign/feedback-inbox-1440.jpg) | [Phone](workspace-redesign/feedback-inbox-390.jpg) |
| Recurring issues | [Desktop](workspace-redesign/recurring-issues-1440.jpg) | [Phone](workspace-redesign/recurring-issues-390.jpg) |
| Business knowledge | [Desktop](workspace-redesign/business-knowledge-1440.jpg) | [Phone](workspace-redesign/business-knowledge-390.jpg) |
| Business playbooks | [Desktop](workspace-redesign/business-playbooks-1440.jpg) | [Phone](workspace-redesign/business-playbooks-390.jpg) |
| Workflow history | [Desktop](workspace-redesign/workflows-1440.jpg) · [Provider activity](workspace-redesign/workflow-activity-1440.jpg) | [Phone](workspace-redesign/workflows-390.jpg) |
| Supporting evidence | [Desktop](workspace-redesign/workflow-evidence-1280.jpg) | [Phone](workspace-redesign/workflow-evidence-390.jpg) |
| Live devices | [Desktop](workspace-redesign/live-devices-1440.jpg) | [Phone](workspace-redesign/live-devices-390.jpg) |
| Settings | [Desktop](workspace-redesign/settings-1440.jpg) | [Phone](workspace-redesign/settings-390.jpg) |
| Team | [Desktop](workspace-redesign/team-1440.jpg) | [Phone](workspace-redesign/team-390.jpg) |
| Billing | [Desktop](workspace-redesign/billing-1440.jpg) | [Phone](workspace-redesign/billing-390.jpg) |
| Review Center | [Desktop](workspace-redesign/review-center-1440.jpg) | [Phone](workspace-redesign/review-center-390.jpg) |

## Reproducing the browser checks

Run `node tests/local/unifiedHomepage.mjs http://127.0.0.1:3711` against a local Next server at that address. Run `node tests/local/pilot.local.mjs --unified-workspace` with the repository’s disposable PostgreSQL, PostgREST and Chromium test tools installed. The authenticated check provisions a fixture workspace, creates a device, saves a versioned procedure and populates feedback before opening the real routes. Both checks accept `REPLOVA_SCREENSHOTS` as an output directory. They default to `tmp/unified-workspace/rendered`.

Append `--accessibility` to either command to scan the rendered desktop and phone layouts with axe. The public check includes the open navigation menus and the embedded Command Center.

## Validation results

| Check | Result |
| --- | --- |
| Unit and SQL tests | All 220 passed on the starting revision and after the redesign. Coverage includes authentication, model budget reservations, ownership and plan limits. |
| Build and schema | TypeScript, the production Next.js build and the read-only schema audit passed. ESLint reported one existing warning in `LocationSwitcherClient.tsx` about a hard navigation after a location switch. |
| Public Playwright | All six target sizes passed. The check opens each desktop menu from the keyboard, restores focus on Escape, opens the phone drawer, switches product visuals and resolves the primary demo link. |
| Accessibility | The homepage, embedded Command Center, all four public dropdowns, mobile drawer and twelve authenticated views passed the axe checks. The desktop and phone scans covered WCAG 2.0 and 2.1 A/AA rules. The authenticated scan identified low-contrast metadata and status labels in the procedure library, Settings and Review Center. The final scan found zero violations after the color corrections. |
| Authentication | The local browser rehearsal passed password entry, restored sessions, both email-link paths, protected navigation, phone layout and the public sample workspace. |
| Demo booking | All three calendar views, time zones, concurrent slot claims, form recovery, local SMTP confirmation and industry attribution passed. |
| Comment analysis | The isolated model rehearsal checked five kinds of comment at two ratings. Rating-only visits made zero model calls. |
| Authenticated Playwright | Twelve routes at six viewport sizes passed in a production build. Checks covered stored rail preference, mobile drawer focus, streamed answers, search, workflow history, original feedback, and denial of recruiting access to an ordinary owner. |
| Devices and owner workflows | Registration, QR handoff, expiry, cross-account denial and assignment passed. The owner rehearsal exercised a script-free visit, analysis retry, approval, pausing and resuming, a simulated provider confirmation, owner verification and reopening. |
| Evidence | Desktop and phone checks covered evidence corrections, owner notes, private reads, duplicate actions, task uniqueness, and inspection of written terms and appointment details. |
| Usage and isolation | Concurrent reply generation produced one model call and one queued reply. Loading activity history, opening the public demo and collecting a rating alone generated no model calls. Scope tests covered three placards across two workspaces, analysis limits, retries and expired leases. |
| Feedback flow and devices | Keyboard and touch navigation opened the two expected urgent submissions at 320, 390 and 1280 pixels. Moving a device preserved historical attribution, and a visit opened before the move expired. |
| Playbooks and chat | The browser opened 27 original responses from an issue, exported the matching CSV, created a playbook and confirmed a saved assignment after reload. It also checked streaming, cancellation, follow-up questions, review status and delayed navigation. |
| Conversation and mobile UI | Two synthetic tenants exercised conversation isolation, concurrent turn reuse, empty contexts, feedback retrieval and browser history. Phone checks covered device handoff, placement editing, playbook assignments, Settings and the live public preview. |
| Queue selection | A disposable 60-location fixture with 100,000 historical records checked that excluded work stayed outside the eligible analysis queue. |
| Hosted staging | Both staging test commands stopped at their credential guard because `.env.staging.local` was absent. |

Review-request campaigns retain the pre-existing dashboard redirect while the campaign UI is paused. The browser rehearsals used disposable PostgreSQL data, local email capture and fixture responses for authentication, AI and providers. Device tests exercised the browser handoff, registration and feedback URL. Writing a physical NFC tag, live Google or Stripe transactions and delivery to external customer inboxes require their respective hardware or service environments.
