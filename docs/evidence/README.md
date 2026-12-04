# Evidence and citations

Select a numbered source in an AI answer, or use the inspection control beside a submission, calculation, procedure or execution. The panel shows the authorized original record, its scope and its timestamp. A historical citation opens its recorded document version or execution revision when one exists.

## Source ownership

| Source | Canonical record and scope |
| --- | --- |
| First-party submissions and imported demo feedback | Feedback ID and active location. The panel reads the original comment, rating and date. |
| Review-based playbook suggestions | Review Center ID and active business location. |
| Policies, training and operational guardrails | Business Knowledge source ID and immutable version. Inspection shows the effective date, approval and current version. Overlapping current policies with the same topic and different text are flagged. |
| Procedures and Business Playbooks | Procedure ID, version and applicable location. The panel shows the steps and operating restrictions of that version. |
| Investigations | Conversation owner, workspace, authorized locations and turn ID. The original link opens the cited turn. |
| Recurring issues | Existing experience-pattern identifier, location and date range, or a recorded lifecycle event ID. |
| Corrective actions | Action ID and proposal or execution revision. |
| Workflows | Issue Playbook ID and recorded activity revision. Confirmed appointment dates are available from the workflow record. Live employee shifts need a scheduling integration. |
| Metrics | Saved turn metrics retain their reporting windows and original counts. Command Center calculations reread the selected dataset and identify the calculation as current. |
| People and roles | Active team directory member or role ID in the workspace. |

## Findings and retrieval

The server assigns source numbers to retrieved records. A model can cite a number supplied in its input. It cannot introduce a record identifier, change an authorization rule or choose a destination URL. Findings store their classification, character range in the saved answer and source numbers. These ranges associate a passage with its evidence without saving another copy of the claim.

A report can distinguish an original observation, a calculated metric, a cited assessment, a possible contributing factor, a hypothesis, missing information and a recommendation. A reference establishes which record was cited. A business owner can inspect whether the record supports the interpretation. Source matching alone cannot establish causation. Earlier answers without claim-level references remain labeled as assessments.

## Access and history

The inspection endpoint derives identity and workspace from the verified server session. The database resolves record selectors against that owner and active business locations. Investigation records also require the originating user and the analysis plan entitlement. The resolver accepts typed identifiers, versions, reporting windows and passage offsets. It returns plain text and generates the original-record URL server-side. Inspection responses use private, no-store caching.

New conversation retrieval receipts contain source references and the reporting scope. New playbook, corrective-action and workflow source lists store passage locators. Legacy internal source links are recognized through the same resolver. Historical excerpts are checked against the accessible original. Where a reference cannot be resolved, the interface reports that the source is unavailable. Reopening a conversation, inspecting an agent result and reusing an investigation all check access again. New turns also retain references for previous answers that contributed to their context.

Superseded documents remain inspectable by an authorized owner. Their version and approval state are visible. Archived investigations and workflows, inactive locations and deleted records are excluded. Existing evidence-bearing playbook snapshots go through the authenticated application reader, which checks each referenced source. The migration does not rewrite historical business records.

## Verification and release

Apply `supabase/migrations/068_source_inspection.sql` before deploying the matching application build. The change adds a service-role inspection function and restrictive read policies for playbook snapshots containing source evidence.

Run the targeted database and application regressions with:

```sh
node --import tsx --test tests/evidenceInspection.test.ts tests/recurringIssueIntelligence.test.ts tests/playbookLibrary.test.ts tests/playbookMigration.test.ts tests/playbook.test.ts tests/correctiveActions.test.ts tests/feedbackInbox.test.ts tests/pilot.test.ts
```

Run the authenticated production-build Playwright rehearsal with:

```sh
node tests/local/pilot.local.mjs --unified-workspace --source-inspection
```

On December 4, 2026, all 38 targeted regressions passed. TypeScript and lint checks passed. The authenticated production-build rehearsal opened citations from all nine workspaces using synthetic records, a deterministic model fixture and local PostgREST. It verified inline claim inspection, keyboard dismissal, accessibility, historical document versions, workspace boundaries and original-record navigation. Deleting a submission withheld both its original answer and a follow-up that depended on it. [Synthetic source inspection](source-inspection.png)
