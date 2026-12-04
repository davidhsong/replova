# Feedback Inbox

The inbox at `/dashboard/feedback` shows original submissions from the owner's authorized locations. Desktop users can inspect a response alongside the list. On a phone the selected response occupies the list area. Selection, search, dates, filters, sort order and page are addressable in the URL.

## Reading and acting on feedback

- Search matches the written comment or recorded placement. The database applies filters before computing counts, pagination and CSV export. Device, location, review status, rating, date, category, topic, employee mention and processing state can be combined. Growth and Agency workspaces can also filter by recorded sentiment, including mixed experiences.
- A recurring issue requires two distinct first-party submissions reporting the same experience at the same location during the selected period. The detail panel links each qualifying pattern to its issue workspace and keeps individual observations and their supporting passages visible. The matching rules are documented in [Recurring issue intelligence](../recurring-issues/README.md).
- Owners can review a submission, correct concern and praise topics, retry eligible failed analysis, inspect related issues, and create or open a corrective plan. Investigations retain a link to the selected response and check its location and date scope when retrieving evidence.
- Existing devices continue to use the anonymous encounter form. The inbox excludes test visits. Previously imported demonstration reviews retain their provenance, original publication dates and transcription flags.

## Data and release requirements

Apply migrations `064_feedback_inbox.sql` and `065_recurring_issue_intelligence.sql` in order after the preceding workspace migrations and before deploying the application. The query functions are available to the service role. The application supplies location IDs resolved from the authenticated workspace.

Newly analyzed comments can include a stored AI summary. Older records retain their original analysis and excerpts. Processing history shows the timestamps and attempt count available for each submission. Owner topic corrections preserve the original comment. Rating-only submissions require no model call.

The device form collects an overall rating and an optional comment. Operational categories and topics supply the available classification. Item-level purchase and service catalog identifiers would require an additional collection field or an authorized transaction integration. The inbox provides review status for triage and preserves submissions as evidence. It offers no anonymous-customer contact or archive action.

## Reproducing the browser checks

Run `node tests/local/pilot.local.mjs --unified-workspace --feedback-inbox` using the repository's local PostgreSQL and PostgREST fixture. Set `REPLOVA_SCREENSHOTS` to select the evidence directory. The harness uses a disposable database, synthetic businesses and a local Responses API fixture.

The regression sends a submission through an existing device with JavaScript disabled, replays the encounter and checks the original text in PostgreSQL. It exercises both polarities in one submission, review and topic corrections, failed analysis retries, evidence in an assistant conversation and creation of a corrective plan. It also checks rating-only submissions, long comments, missing device names, combined CSV filters, cross-workspace access and return navigation on page 59 of a 1,500-response inbox.

The repository suite passed all 221 tests. Type checking passed. ESLint reported one existing warning in `LocationSwitcherClient.tsx` and zero errors.

The optimized build passed. Playwright completed the inbox regression against that build, including accessibility checks on the open detail panel at both viewport sizes. The browser screenshots show the labeled synthetic workspace.

| Viewport | Inbox | Selected submission |
| --- | --- | --- |
| Desktop, 1440 × 900 | [Response directory](feedback-directory-desktop.png) | [Submission details](feedback-details-desktop.png) |
| Phone, 390 × 844 | [Filtered response](feedback-directory-mobile.png) | [Submission details](feedback-details-mobile.png) |
