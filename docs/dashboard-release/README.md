# Dashboard integration and release review

Reviewed December 4, 2026 on `redesign/unified-workspace` against Phase 0 commit `1240078`.

**Hold production promotion until the deployment checks below are complete.** The local test environment exercises the application, database migrations, HTTP handlers and scheduled worker together. Hosted authentication delivery, live provider effects and physical hardware require separate acceptance. The branch is staged for review.

[Route and navigation inventory](routes.md) · [Verification and screenshots](verification.md) · [Phase 0 audit](../dashboard-audit/README.md)

## Operational lifecycle

The test submits three separate anonymous reports about delayed pickup through the script-free customer form. It uses both the original placard URL and the prefixed URL. Each submission receives its own encounter. The worker classifies the reports using a synthetic structured model response. The database retains all three originals and detects a specific pickup pattern.

From the issue, the owner opens an investigation that retrieves the original feedback and the approved pickup procedure at version 1. The owner follows the issue's workflow link, reviews the exact procedure, location, threshold and approval requirement, and authorizes the rule. The next worker check records a proposal with the three feedback IDs. A human reviews the proposal before a later worker invocation creates an assigned task. The task, approval, execution and monitoring result share one corrective-action record.

Monitoring compares the share of feedback mentioning the issue in two distinct periods. The synthetic fixture advances its observation dates so the test can finish without waiting two weeks. Command Center shows the denominators and the limited-sample qualification. This verifies the measurement path. The fixture cannot establish that an intervention caused a change in customer experience.

In the measured example, the baseline contained three matching complaints in 171 submissions. The follow-up contained one submission with no matching complaint. That single response is insufficient to conclude that pickup improved. [Recorded outcome](lifecycle-outcome.jpg)

## Changes since Phase 0

| Capability | Phase 0 | Final implementation and boundary |
| --- | --- | --- |
| Command Center | Feedback summaries, charts and links to themes | Scoped briefing, comparable time windows, priorities, recent operations and before/after outcomes with source inspection. |
| Ask Replova | Scoped questions and limited retained chat | Persistent conversations, context selection, individual investigations, source inspection and reviewed action proposals. Model output carries no execution authority. |
| Operational agents | Workers and tools spread across feature pages | Four catalog entries expose triggers, permissions and actual run history. Workspace investigation is conversational, feedback analysis is a background classification service, provider coordination is owner-authorized, and feedback workflows use deterministic rules. |
| Business Knowledge | Roles and procedures primarily in the procedure library | Scoped, versioned sources, approvals, effective dates and linked procedures. Retrieval checks current access and preserves the version used. |
| Feedback Inbox | Stored submissions, filters, correction and export | Original submission, analysis state, multi-topic evidence, related issues and reviewed state. The legacy placement report remains available. |
| Recurring Issues | Category rankings and historical observations | Specific repeated experiences with distinct supporting submissions, per-location frequency, sample qualifications and a direct path into investigation or workflow configuration. |
| Corrective Actions | Issue plans, checklists and assignments | A proposal, approval, assignment, recorded result and outcome review have a shared identity. A human completes physical work. |
| Business Playbooks | Versioned procedures, proposals, teams and tasks | Searchable approved procedures with operating restrictions, historical versions and workflow references. The existing editor, proposal queue and team task directory remain available. |
| Workflows | Scheduled plans, simulation and constrained provider visits | Owner-authorized triggers can create internal tasks for an exact procedure and evidence threshold. Standing grants and individual approvals are distinct. Provider dispatch retains its separate capability checks, receipts and reconciliation. |
| Evidence | Feature-specific snippets and links | The shared inspector resolves authorized original records, exact document versions and calculated evidence. Opening an old citation rechecks current access. |
| Live Devices | Provisioning, private transfer, location assignment, preview, revocation and customer collection | Same device identifiers and unchanged public URL contract. Device enrollment and customer feedback remain separate. A browser can verify the URL and encounter, while radio writing and installed-tag placement require hardware. |
| Identity and locations | Managed signup and recovery, cookie sessions, workspace provisioning and location selection | Existing identity and business IDs continue to determine access. Changing a location from a scoped detail returns to a valid list. An old provider-history bookmark checks access and retains its location. |
| Reviews and settings | Public reviews, queue, reply preferences and some backend-only controls | Review totals now aggregate all matching records on the server. Review intelligence, low-rating alert thresholds, Agency reply voice and report branding are reachable. Saving settings after a location change prompts a refresh. |
| Adjacent products | Recruiting, Studio, billing, competitors, demos and staff directory | Existing routes remain. Recruiting has a separate allowlist. Studio data belongs to the connected channel. Team directory membership does not grant an employee a login. Demos retain synthetic data. |
| History and notifications | Distributed history, real email alerts and digests | Conversation history, run activity and decisions remain available at the relevant record. There is no global activity feed or notification inbox. |
| Review campaigns | Dashboard entry already redirected while backend handlers remained | Compatibility redirect retained. Campaign delivery remains a release-policy discrepancy with the feature brief. Resolve delivery claiming and ambiguous sends before reopening campaigns. |

## Architecture and security

- The authoritative entities remain feedback, recurring observations, procedure versions, grants, corrective actions, assignments and worker receipts. The UI links to these records instead of copying their content into other workspaces. A workflow execution reuses its corrective-action ID. [Execution contract](../authorized-workflows/README.md)
- Public feedback consumes a short-lived encounter. Test visits stay out of customer metrics. A static placard URL can be shared and does not prove presence or identify a customer. [Tap route](../../app/t/%5Bplacard%5D/route.ts)
- Session identity supplies the account. The server intersects requested locations with accessible locations before loading evidence or acting. Because many handlers use service-role reads, these server predicates are part of the security boundary. The new review aggregates independently require an owner/location match, restrict execution to the service role and gate review intelligence by plan. [Review SQL](../../supabase/migrations/071_review_center_summary.sql)
- Approval and dispatch verify current authorization, pinned procedure, policy version, assignee and evidence. Transactional receipts and locks protect against duplicate execution. Losing source access can redact historical evidence. Customer text and uploaded passages supply data only. [Workflow SQL](../../supabase/migrations/070_authorized_workflows.sql) · [Evidence inspection](../../lib/evidenceInspection.ts)
- Managed authentication, rate and job controls, restricted upload support, recruiting access, file validation, OAuth secrets and plan gates remain server responsibilities. Secret rotation, hosted grants, storage policy state, real callback wiring and production log retention require environment-level checks. [Original security review](../dashboard-audit/findings.md)
- Business Knowledge supports manual entry and validated UTF-8 plain text up to 32 KiB. Document parsing, OCR, payroll or shift ingestion and general-purpose tool creation are outside the implemented integration. Source conflict detection uses explicit topics and versions. Implicit policy contradictions require a person to review them. [Knowledge source contract](../business-knowledge/README.md)

## Integration status

| Integration | Verified scope | Qualification |
| --- | --- | --- |
| PostgreSQL, PostgREST and Supabase | Local migrations, ownership, persisted sources, task and workflow transitions | The local Auth transport supplies synthetic identities. Managed email delivery and live schema drift require staging. |
| OpenAI Responses API | Shared wrapper, structured classifier and investigation responses in the workflow | Local model transport returns synthetic responses. Output quality on real operating data, latency, spend and quotas require separate evaluation. |
| Google Business and Places | Existing authentication, review management, competitor paths and server gates | Live OAuth, place search, sync and posting depend on approved access, credentials and feature flags. |
| YouTube | Owned cached channel, videos, playlists, queue and automation settings | The disconnected/reconnect state is intentional in the fixture. Live publishing requires explicit confirmation and a qualified account. |
| Stripe, email, provider gateway | Existing billing, delivery, simulation and authorization paths | The review triggered no charge, customer email or provider booking. Live transport and uncertain delivery recovery require sandbox credentials. |
| NFC and QR | Public form, durable placard identifier and device software flows | Confirm a physically installed tag and a newly initialized blank device on supported phones. Existing installed tags keep their original URL. |

## Preserved limitations

The feature brief and the Phase 0 implementation already differed in several places. Campaign sending has no active dashboard entry. Google review sync requires the deployment flag and approved API access. The legacy sync endpoint remains available behind that gate. Studio channel knowledge editing and enabling automated drafting have backend support beyond the controls exposed in the dashboard. Automatic public YouTube publishing remains unavailable. These conditions matter when describing subscription entitlements or training customers. [Phase 0 capability register](../dashboard-audit/capabilities.md)

The operational pages share the dashboard shell, editorial headings, neutral surfaces and common controls. Recruiting, Studio, billing, demos and older procedure administration retain page-specific presentation and local CSS values. Their complete migration to one token set is outstanding. The exact Replova logo and licensing notices were preserved.

## Deployment checklist and priorities

1. Apply migrations in order to a restored staging copy, including 070 for grants and 071 for review aggregation. Confirm expected indexes, RLS grants, owner identity linkage and read access with representative old accounts. Keep the previous application artifact and verify the rollback procedure.
2. Verify managed sign-in, recovery and confirmed email changes, scoped reads across two tenants, an actual NFC tap, revocation, a fresh scan and one full reviewed workflow in staging. Check that no task exists before the required approval.
3. Confirm pilot worker and quarter scheduler configuration and measure lag. The checked-in review sync and reply queue schedules are daily, while the feature contract specifies six hours and fifteen minutes. Verify actual external schedules and align the contract, infrastructure and product copy.
4. Confirm enabled provider, Google, YouTube, Stripe and email integrations against their approved sandbox accounts. Reconcile uncertain effects before retry. Keep the campaign pause aligned between its API and UI until delivery is safe across concurrent attempts.
5. Inspect database query plans and tail latency on representative tenant sizes. Monitor missing sources, stale grants, blocked approvals, delayed jobs, duplicate receipts, failed review reads and model budget exhaustion. Test keyboard and screen-reader announcements with assistive hardware and software used by customers.
6. Resolve remaining product decisions about employee shifts, general-purpose agent building, and consolidated notifications only if businesses need them. Current execution authority extends to specifically implemented tools. Physical work, unsupported third-party actions and measured revenue attribution remain outside that boundary.
7. Obtain the release owner's decision, promote the verified application and migration set, then repeat read-only smoke checks and monitor error rates. This audit makes no deployment changes.
