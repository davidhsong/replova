# Corrective actions

Open **Corrective actions** in the dashboard. Owners can draft a proposal directly or start from a recurring issue, an original submission, a completed AI investigation, a conversation, a corrective Playbook or a current approved procedure. Existing Playbooks retain their original workflow history. The register links to them and shows proposals by location, assignment and stage.

A proposal saves its source identifiers, excerpts, procedure or knowledge versions, proposed improvement, owner, execution method, priority, due date, expected impact and success criteria. Anonymous feedback remains in the inbox. Drafting uses scoped retrieval and the existing investigation or Playbook recommendation where available. An owner can edit the proposal before submitting it for approval.

## Approvals and execution

Only the authenticated workspace owner can make decisions or record results. The responsible person is an operational assignment. Each accepted change appends a timestamped event, actor, revision and proposal snapshot. Revision checks and a transaction lock prevent stale approvals and repeated internal task creation. Editing an approved proposal returns it to draft. An owner can request changes, reject or cancel unstarted work.

- **Recommendation** records a human review and its result.
- **Human task** requires an owner-reported completion result. A blocker and its resolution are recorded separately.
- **Create internal task** creates one assigned task in the existing task directory after approval and an explicit start. Completion requires a finished task matching the approved instructions, assignee, priority and due date.
- **Provider work** uses the existing workflow record, verified provider integration and separate authorization. The corrective-action register does not send messages, book providers, inspect equipment or verify physical work. External ticketing, scheduling and workforce dispatch need separate integrations.

## Measurement

For a linked recurring issue, execution freezes the baseline count of matching submissions, all eligible submissions and pending analysis. Follow-up starts on the next local calendar day after completion and runs for the same number of days. The owner can record an interpretation once the full follow-up window closes. The report flags fewer than 20 submissions in either period and outstanding analysis. Improvement is observational. Closing the action never resolves the source issue. Actions without a matched recurring issue track completion, elapsed time and the recorded result.

## Verification and release

Apply migration `066_corrective_actions.sql` after migration 065 and before deploying the application. The focused database regressions cover ownership, assignment, revisions, protected history, approval, rejection, cancellation, blocked execution, repeated starts, completed tasks and outcome snapshots. The production-build browser rehearsal uses local synthetic data to exercise issue, procedure and conversation intake, the task workflow, source inspection, queue filtering and accessibility.

Run `node --import tsx --test tests/correctiveActions.test.ts tests/recurringIssueIntelligence.test.ts` and `node tests/local/pilot.local.mjs --unified-workspace --corrective-actions`.

Verification passed on December 4, 2026. All three focused automated tests passed. Playwright covered manual, issue, procedure, AI conversation and existing Playbook proposals, including cancellation, requests for changes, internal task creation, monitoring and both page accessibility checks. Type checking and targeted lint passed.

[Action register](action-register.png) · [Action detail](action-detail.png)
