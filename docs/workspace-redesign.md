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
| Access | Supabase session and workspace ownership checks, active subscriptions, plan limits, recruiting allowlists and developer gates remain server-side. The migrations define RLS and RPC permissions. |
| Other workspace tools | Retain reviews, competitors, review requests, billing, Google Business, provider settings, recruiting and gated YouTube tools. Preserve scheduled jobs, notification delivery and API contracts. |
| Test facilities | Unit and SQL tests, an isolated PostgreSQL/PostgREST browser rehearsal and a public sample workspace allow local validation. Hosted staging tests require separate credentials. |

The starting workspace used small text, cool tinted cards, a three-column layout and hidden page headings. Public pages used a different font stack and several competing global heading rules. There is no general cross-record search index, persistent conversation archive, agent marketplace or notifications inbox. Navigation should expose supported destinations and distinguish available functionality from planned integrations.
