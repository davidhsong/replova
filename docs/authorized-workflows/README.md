# Authorized feedback workflows

A location owner can authorize an exact internal task from an approved Business Playbook. Open **Workflows** in the dashboard, choose a location, recurring issue and playbook, review the task and assignee, and authorize the threshold and approval policy. In **Each run** mode the owner reviews the individual proposal and its sources in Corrective Actions. A standing grant allows the scheduler to create the specified task when enough fresh evidence accumulates.

## Execution path

| Responsibility | Implementation |
| --- | --- |
| Collection and analysis | Existing Tap encounter, feedback analysis jobs and source-matched classifications. Test visits and imported public reviews are excluded. |
| Trigger investigation | The existing recurring-observation function identifies a specific experience by canonical topic or normalized matching passage. A rule requires 2–20 distinct matching submissions within 14 local calendar days, measured at one active location. |
| Planning | The scheduled path deterministically builds the proposal from the pinned playbook, verified assignee, feedback references and current policies. The issue view opens the existing conversational investigation. An agent can propose a corrective action through the existing reviewed proposal path. Agent output carries no workflow authority. |
| Authorization | Migration 070 provides owner-scoped configuration and a single scheduled command. An immutable grant specifies location, issue, threshold, approval policy, playbook ID and version, assignee, task method, exact title and steps, priority and monitoring period. |
| Dispatch | The existing pilot cron checks up to four due rules per invocation. The owner can also check a rule manually. One open action per rule continues through proposal, approval, task creation, human completion and outcome review. |
| Output and measurement | The existing corrective-action state machine writes the task and owns its lifecycle. A completed human assignment enters monitoring. Its outcome review compares matching and total submissions before and after completion and retains the sample sizes. |
| Provider operations | The provider history link opens the existing incident and appointment executor. This separate authorization already requires location-specific configuration, verified capabilities, business constraints and durable provider receipts. |

## Authorization and isolation

Dashboard requests resolve the signed-in account and accessible active locations. The database checks the grantor, workspace account, location ownership, status, current playbook, version, task assignee and scope. SQL derives task inputs. Feedback passages, uploaded text and model output supply evidence only. The approval and start checks apply when reached from either the scheduler or the ordinary corrective-action interface.

Free-text playbook conditions, requirements, restrictions, or an applicable approved policy or guardrail require individual owner approval. Conflicting policy texts under the same topic block execution. The current policy IDs and versions must still match the run at approval and dispatch. Editing or pausing a grant requires its current revision and cancels unstarted proposals. A started task survives a grant change and retains its original history. The evidence inspector rechecks current access when opening a source.

## Persistence and recovery

- `workflow_rules` holds schedule state. `workflow_versions` records the author, time and exact grant for each revision, including pauses.
- `workflow_runs` uses the existing corrective-action ID. It links the grant revision, feedback window and policy versions. `workflow_inputs` consumes each feedback ID at most once per rule, including after cancellation. A distinct group of new observations is required for a later proposal.
- `workflow_events` records verification and retrieval receipts and failed checks. The existing corrective-action events distinguish workflow transitions from human decisions. Task creation, its ledger entry, the trigger receipts and the resulting action state commit transactionally.
- Scheduling uses row locks and skips claimed rules. A successful check becomes eligible again after five minutes. Actual latency depends on queue depth and cron availability. Selected transient database errors retry after two and four minutes. The third failure or a permanent failure blocks the rule pending owner review. If the database or scheduler is down, uncommitted work remains eligible after recovery.
- The owner can reject or cancel pending work. After dispatch, people manage the real task and record completion. Unknown provider outcomes use the existing reconciliation mechanism and original idempotency key. A committed appointment requires an explicit change request.

## Verification

Run the focused regression suites with `npx tsx --test tests/authorizedWorkflows.test.ts tests/correctiveActions.test.ts tests/pilot.test.ts tests/recurringIssueIntelligence.test.ts tests/playbookLibrary.test.ts tests/evidenceInspection.test.ts`. The isolated Playwright rehearsal is `node tests/local/pilot.local.mjs --unified-workspace --authorized-workflows` using the existing local PostgreSQL, PostgREST and Chromium setup. Set `REPLOVA_SCREENSHOTS` to choose the screenshot directory.

| Synthetic scenario | Assertion |
| --- | --- |
| A. Recurring complaint | Multiple verified observations produce one scoped proposal with feedback and playbook references. |
| B. Standing grant | Only the exact approved task is created. Human completion and subsequent outcome review remain separate transitions. |
| C. Individual approval | An unapproved task cannot start. Changed playbooks and conflicting or revised policies invalidate stale authorization. |
| D. Provider unavailable | Capability checking records the missing integration and suppresses further dispatch. No external side effect occurs. |
| E. Duplicate delivery | Existing encounter submission deduplication, per-rule input receipts, competing checks and task counts guard against duplicate effects. |
| F. Untrusted text | A customer instruction to publish and an uploaded policy instruction to bypass approval cannot authorize additional tools. |

The six focused suites passed all 17 tests. The browser rehearsal used a real owner session against local fixture services, opened an original feedback citation and followed the execution from the system directory. Three distinct submissions produced one corrective action. Approving it produced one internal task and one start receipt under overlapping checks. The directory and execution page passed the automated WCAG 2 A/AA and 2.1 A/AA checks in the rehearsal.

Synthetic captures show the [workflow directory](synthetic-workflow-directory.png), [execution timeline](synthetic-workflow-execution.png) and [paused workflow on mobile](synthetic-workflow-mobile.png).

## Operating limits

Only the authenticated workspace owner can grant authority or approve an individual run. Directory roles can receive tasks. Delegated manager sign-in and multi-party approvals require additional identity and policy support. The scheduled investigation checks evidence and operational context deterministically. Narrative AI investigation remains available on demand.

A grant covers one internal task. Communications, schedule changes, purchases, public replies and third-party writes cannot be added to a feedback workflow. Provider dispatch is available through the existing separately authorized channel at configured pilot locations. A live vendor receipt requires that integration. The rehearsal uses synthetic records and exercises no live vendor or paid model.

Conflicts with different topic identifiers or implicit contradictions in prose need human review. Policy validation briefly locks the knowledge-version table against concurrent publication during approval and dispatch. High-volume deployments should measure scheduler lag, lock waits and recurring-observation query latency against their own feedback distribution. Migration 070 must precede serving the new dashboard and cron code.
