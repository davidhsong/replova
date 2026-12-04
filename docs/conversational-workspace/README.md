# Replova conversational workspace

Growth and Agency owners can open **Ask Replova** from the workspace navigation, select a location and reporting period, and ask a question about operations. Each conversation retains its original scope. History supports search by title, renaming, pinning, reopening and archiving. Starter retains its existing assistant.

## Screenshots

Playwright captured these views with synthetic business records and a local model fixture. The investigation compares two adjacent seven-day periods. The approval screen shows the result of writing a corrective plan to the test database.

| State | Desktop | Phone |
| --- | --- | --- |
| Start a conversation | [Composer and suggested questions](assistant/new-conversation-desktop.png) | [Compact context controls](assistant/new-conversation-phone.png) |
| Investigate a complaint | [Answer, evidence and proposal](assistant/investigation-desktop.png) | [Review the evidence](assistant/evidence-phone.png) |
| Follow a request in progress | | [Live execution status](assistant/retrieving-answer-phone.png) |
| Approve and revisit work | | [Saved plan](assistant/approved-plan-phone.png) · [Pinned conversation](assistant/conversation-history-phone.png) |

## Evidence and authority

The assistant reads the current owner's accessible locations, reporting dates and selected source focus on the server. It uses feedback counts, comparison metrics and bounded excerpts, and can retrieve active procedures, team roles, prior investigations and Playbook activity. The sources panel opens the underlying Replova records. A reopened conversation displays its saved evidence. Revoking access to a location also prevents reopening conversations that include it.

The model can explain evidence and suggest a next step. Replova constructs source links and action controls, checks the current owner and supporting feedback again at approval, and saves the internal plan through the existing Playbook workflow. Provider outreach and booking require the existing integration, permissions and workflow authorization. Channel-specific knowledge, uploaded attachments and employee shifts have no workspace-wide retrieval path in this release.

## Verification

The local browser suite uses an isolated PostgreSQL database, PostgREST, authenticated test sessions and a fixture Responses endpoint. It checks a populated location, an empty second location, access from a different owner, saved evidence, procedure retrieval, scoped investigation history, explicit plan approval, reloads, title search, pinning, archiving, failed transport, retry and stopping an active answer. It checks browser errors and runs axe on the desktop starting screen and investigation. The fixture exercises streaming and persistence. Live model answer quality and external provider execution require separate evaluation.

With the repository's local pilot tooling and Chromium installed, run the following from PowerShell.

```powershell
$env:PILOT_POSTGREST_IMAGE = 'postgrest/postgrest:v13.0.7'
$env:REPLOVA_SCREENSHOTS = 'tmp/conversation-acceptance'
node tests/local/pilot.local.mjs --unified-workspace --conversation-workspace --dashboard-regression
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
```

### Regression results

| Check | Result |
| --- | --- |
| Repository tests | 220 passed, zero failed or skipped |
| TypeScript and optimized application build | Passed |
| ESLint | Zero errors. One pre-existing navigation warning in `LocationSwitcherClient.tsx` |
| Focused browser journey | Passed evidence retrieval, a directory query, missing feedback, prior investigations, plan approval, persisted context, cancellation, retry and conversation management |
| Access boundaries | Passed cross-owner denial, isolation between locations, withdrawal of access to a saved location and direct database access checks |
| Dashboard regressions | Passed 12 authenticated routes at six viewport sizes from 390 to 1920 pixels, plus protected entry, workflow activity, search, response details, a streamed answer and mobile navigation |
| Accessibility | Axe reported zero WCAG A/AA findings in the desktop start and investigation screens |

## Release dependency

Apply [migration 061](../../supabase/migrations/061_assistant_conversations.sql) before releasing the application build. It creates the conversation, turn, evidence and approval storage with service-role access. Model usage follows the existing Responses API budget, receipt and reconciliation rules. An uncertain model dispatch can require reconciliation before another attempt.
