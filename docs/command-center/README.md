# Command Center

The Command Center at `/dashboard` brings together customer ratings, repeat complaints, open corrective work and recorded AI and workflow activity. The location and date controls apply to the briefing, charts and drill-downs. A selection is remembered for 30 days in the current browser and workspace. An explicit URL filter takes precedence.

## Reading the dashboard

| Measure | Definition and scope |
| --- | --- |
| Submissions and average rating | Non-test submissions in the shared Feedback Inbox dataset, using each location’s calendar day. The average divides total rating points by all submissions. No responses yields an unavailable average. |
| Rated 4–5 stars | Four- and five-star submissions divided by the same submission count. This measures ratings, independent of sentiment classification. Comparison uses the immediately preceding equal-length window. All time has no comparison. |
| Change in high ratings | The briefing reports a direction only when both periods have at least 20 submissions and their 95% Wilson intervals do not overlap. The raw values remain inspectable at smaller sample sizes. The current day can be incomplete. |
| Feedback by topic | The existing dashboard aggregate counts each category once per submission, prioritizing a concern when both polarities appear for the same category. Different topics from a mixed submission can contribute separately. |
| Recurring issues | The existing detector matches distinct, analyzed first-party submissions about the same experience at one location. Two or more supporting submissions qualify a pattern for the selected window. |
| Operational priorities | The most recent corrective-action revision through period end determines whether approval is pending, work is blocked or an in-progress human task is overdue. Older open work carries forward. The list shows up to four corrective actions plus relevant issues, flagged feedback and recorded failures. A historical item opens its current record and activity history. |
| AI and workflow activity | Counts recorded transitions during the period, with an inspectable latest event in each category. Investigation turns require the user’s entitlement and ownership. A location filter excludes investigations covering additional sites. Workspace-wide investigations use UTC. Provider execution requires a recorded receipt. A verified workflow requires an owner verification event. |
| Corrective action outcomes | The three latest reviews in the period use the action’s saved baseline and follow-up samples at its own location. Each rate divides matching reports by non-test first-party submissions in that window. Pending analysis, small samples and seasonal changes affect interpretation. |

The existing rating aggregation feeds both the dashboard and citation inspector. Ask Replova uses the same weighted rating calculations. Operational aggregation runs in PostgreSQL under a service-role-only function that checks the actor, active workspace and locations. It returns bounded record summaries. The application reads fresh operational records on each server request so that approvals and access changes take effect on reload. A failed data source has its own retry state.

## Verification

Run the targeted suite with:

```sh
node --import tsx --test tests/commandCenter.test.ts tests/recurringIssueIntelligence.test.ts tests/correctiveActions.test.ts tests/evidenceInspection.test.ts tests/interactiveDashboardPreview.test.ts
```

Run the authenticated local production-build browser check with:

```sh
node tests/local/pilot.local.mjs --unified-workspace --command-center
```

All 12 targeted regressions passed on December 4, 2026. The database fixtures cover weighted calculations, a 2,000-submission reporting window, test exclusions, the midnight boundary in Los Angeles, approval history, isolation, plan access, recorded provider receipts and archived runs. TypeScript and targeted lint passed.

Authenticated Playwright checks passed at 1440px and 390px, with no automated accessibility violations. Checks covered chart controls, evidence inspection, scoped Ask Replova access, approval links, remembered filters, an empty location, a one-response location and recovery after a failed RPC. The complete page captures use labeled synthetic data. [Desktop capture](command-center-desktop.png) · [Mobile capture](command-center-mobile.png)

Apply `supabase/migrations/069_command_center.sql` before releasing the application. Revenue, repeat purchases and causal attribution are outside the available data.
