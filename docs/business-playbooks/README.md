# Business playbooks

At `/dashboard/playbooks`, owners can search procedures by title and filter by category, approval status and location. Each entry shows the owner, current version and last update. Open a version to inspect its instructions, source evidence, restrictions and linked use. The directory also links to proposal review, team tasks, issue plans and provider workflow history.

## Procedure ownership

The procedure library continues to use `playbook_procedures`, `playbook_versions` and `playbook_change_proposals`. The original editor at `/dashboard/playbook` retains version comparison, directory assignments, review-based suggestions and tasks. Issue-specific plans and provider activity continue to use `issue_playbooks` and their existing authorization and activity records. The library reads these records directly.

Manual creation starts a draft. The owner can edit, activate or archive it. On-demand generation starts from a location-specific recurring issue with at least two supporting submissions in the chosen period. It retrieves matching knowledge and procedures, original feedback and previous corrective work. Generated instructions start as a pending proposal with the supporting evidence attached. The owner can revise or reject it. Approval and application are separate steps. Concurrent edits use the existing revision checks.

## Agent and execution behavior

- Investigations retrieve current approved procedures for the selected location and shared workspace procedures. A workspace-wide question can retrieve shared procedures. Each citation records the procedure identifier, version and passage.
- The version snapshot contains the trigger, prerequisites, permitted corrective-action method, restrictions and any owner-recorded policy conflict. Narrative instructions guide investigation and human review. The database enforces approval, location, version, permitted method and the recorded conflict hold at corrective-action approval and start.
- Conflicting permitted methods are surfaced during retrieval. An owner resolves conflicting policy language and can record a hold while doing so. Natural-language policy comparison requires human judgment.
- Opening an issue investigation is an owner action. A recurrence threshold makes an issue eligible. It does not authorize dispatch. Provider outreach and booking continue through the existing verified integration and workflow authorization.
- The activity list links to saved investigation turns, corrective-action decisions and results, and workflow plans that cited the procedure. Historical use retains its original version. Older records without a procedure citation have no inferred linkage. For a linked workflow predating knowledge capture timestamps, the displayed date is the plan creation date.

## Release and verification

Apply `067_operational_playbook_library.sql` after migration 066 and before deploying this application version. It adds a service-role read view, an owner-scoped usage query and validation triggers on the existing records.

On December 4, 2026, all 34 targeted tests passed. Coverage included manual creation, concurrent updates, approval and rejection, archive, location and workspace boundaries, blocked methods, policy conflict holds, superseded versions, task execution and provider workflow reconciliation.

```sh
node --import tsx --test tests/playbookLibrary.test.ts tests/playbookMigration.test.ts tests/playbook.test.ts tests/correctiveActions.test.ts tests/recurringIssueIntelligence.test.ts tests/pilot.test.ts
node tests/local/pilot.local.mjs --unified-workspace --playbook-library
```

The Playwright rehearsal used a production build, a local database, PostgREST and a deterministic model fixture. Three synthetic restroom complaints led to a reviewed playbook, a cited investigation and an owner-approved recommendation with a completion record. After an edit created version 2, version 1 still showed the historical action. Directory search and automated accessibility checks on both pages passed. No live model or provider calls were made.

[Directory screenshot](playbook-library.png) · [Procedure detail screenshot](playbook-detail.png)
