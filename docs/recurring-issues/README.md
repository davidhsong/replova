# Recurring issue intelligence

## Starting point

The previous workspace counted mentions by operational category. A category could contain unrelated experiences, and a single response could appear beside the same investigation and Playbook links as a repeated concern. The analysis worker already checks quoted passages against the original comment. The inbox retains each submission and its individual observations. The assistant already supports private conversations, evidence retrieval, approved procedures and owner-approved corrective plans.

The issue directory uses independent submissions as the unit of evidence. The existing theme view remains available for browsing praise, isolated concerns and broad categories. A category can have multiple recurring issues.

## Detection and comparison

The directory starts with the last 30 days. Only anonymous first-party, non-test submissions with completed analysis and a concern passage found verbatim in the original text can contribute to a pattern. Several mentions in one encounter count once for that pattern. Mixed submissions can support multiple distinct concerns and retain their positive observations in the inbox.

Matching uses the operational category plus a narrowly defined experience. For example, “collection took ages” and “waited for pickup” can support pickup delays. Delivery waits form a separate pattern. For wording outside the explicit rules, an exact normalized passage supplies the grouping key. This conservative fallback misses some paraphrases. Correcting or removing a classification changes the live observations. Previously approved evidence snapshots retain the passages the owner saw.

Each location needs two distinct supporting submissions in the selected period. The all-locations view shows where the same pattern qualifies independently. The first and latest dates apply to that reporting window. The denominator includes all first-party submissions at that location, including rating-only responses. All-time views show counts. Equal-length comparisons require at least 20 responses in each period and non-overlapping 95% Wilson intervals for a rising or falling label. These measures describe the submitted feedback, which is a self-selected sample.

The comparison also checks processing coverage. When more than 10% of submissions in either window still need analysis, the directory shows “Analysis incomplete.” A missing prior sample produces “Limited sample.”

## Investigations and actions

**Investigate with Replova AI** opens a private, location-scoped assistant run. The existing orchestrator retrieves up to eight original passages plus relevant approved knowledge, active procedures, operational roles, earlier investigations and corrective plans. The assistant records its sources and streams real execution status. Owners can reopen the run or read the latest findings in the issue detail. Structured live staffing schedules require a separate integration. Approved written operating guidance can supply known schedule constraints.

The initial investigation uses structured output. Replova computes the confirmed count directly from the saved evidence metrics. A contributing factor needs a reference to a matched feedback passage and another to applicable business guidance or a linked workflow. The renderer drops invalid references, conflicting guidance and unlinked historical category plans from that section. Hypotheses, missing information and recommended next steps have separate headings. Follow-up questions use the same saved conversation scope.

An owner can approve a category Playbook for a specific pattern. The database saves the Playbook association, observation IDs, exact passages and denominator together. The same Playbook can address multiple patterns. Both the issue and the Playbook link back to the association. Editing a plan or completing its tasks does not change the issue’s resolution status.

Monitoring captures a baseline. Owner confirmation requires at least seven elapsed days, 20 submissions in each sample, completed follow-up analysis, a lower issue share and a written reason. Two further matching submissions after verification allow the owner to reopen the issue. Each transition appends a protected record. Repeated or stale transitions are rejected. A monitoring baseline with fewer than 20 responses can be replaced when enough feedback arrives. The earlier snapshot remains available in the timeline.

## Release and regression

Apply `supabase/migrations/065_recurring_issue_intelligence.sql` after migration 064 and before deploying the application. Existing theme URLs remain available. Historical imported demonstration reviews are visible in theme analysis and the inbox. They are excluded from first-party issue detection.

Run `node --import tsx --test tests/recurringIssueIntelligence.test.ts` for the database regression. Run `node tests/local/pilot.local.mjs --unified-workspace --recurring-issues` for the production-build Playwright rehearsal. The fixture uses synthetic businesses, local PostgreSQL and PostgREST, and a local Responses API substitute.

The December 4, 2026 verification passed all 223 automated tests and the isolated production-build browser run. Desktop and mobile issue accessibility checks passed. The final browser run also checked that the investigation retained the same denominator after visiting the original feedback and that a different workspace received the missing-page response. Project type checking passed. Project lint reported one existing navigation warning in `LocationSwitcherClient.tsx`. The earlier combined inbox and issue run passed its browser assertions and encountered a Windows temporary-directory cleanup error. The final issue run completed teardown successfully.

| Regression | Verified behavior |
| --- | --- |
| Matching and corrections | Paraphrased pickup complaints group together. A late delivery stays separate. Praise and duplicate mentions do not inflate counts. Correcting a live classification preserves evidence in earlier approval snapshots. |
| Scoping and trends | Two locations can qualify separately. A low-volume location shows limited evidence. A rising rate can be traced to the original submissions and the denominator for each period. |
| Investigation | A missing procedure produces an explicit empty state. Adding an approved procedure and relevant operational role makes both available to the location-scoped investigation. The report test rejects uncited factors, conflicting guidance and unrelated historical plans. |
| Actions and outcomes | Approval links a real Playbook and captures exact observations. The Playbook links back to the issue. Stale transitions fail. Monitoring, owner verification and reopening are tested against subsequent feedback. |
| Permissions and inbox integration | Anonymous and authenticated database clients cannot read private issue functions or history. A second workspace cannot open the issue. The linked inbox rehearsal exercises encounter replay, mixed feedback, filtered export and pagination across 1,500 submissions. |

## Rendered workspace

These Playwright captures use labeled synthetic submissions. The directory shows how the same complaint can qualify at two locations with different levels of evidence. The detail view shows the numerator, denominator and underlying passages. Opening an original submission and returning to its issue preserves the reporting period used for the investigation.

| View | Desktop (1440 × 900) | Mobile (390 × 844) |
| --- | --- | --- |
| Issue directory | [Desktop directory](issue-directory-desktop.png) | [Mobile directory](issue-directory-mobile.png) |
| Issue detail | [Desktop detail](issue-detail-desktop.png) | [Mobile detail](issue-detail-mobile.png) |
| Investigation and sources | [Investigation report](issue-investigation-desktop.png) | |
