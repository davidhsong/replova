# Operational agents

## Execution inventory

| Mechanism | Trigger and tools | Authority and record |
| --- | --- | --- |
| Feedback analysis service | Minute pilot worker claims eligible feedback, classifies with a structured Responses call and validates excerpts against the comment. | Location settings and allowance, leased writes, bounded attempts and model budget. Status, attempt count and evidence live on the submission. |
| Workspace investigation | An owner sends a question. Fixed retrieval reads feedback, metrics, procedures, directory, earlier investigations and Playbooks. Roster questions use a deterministic lookup. | Owner, plan and location scope are checked on the server. Turns store question, evidence, outcome and failure information. An explicit approval can create an internal corrective plan. |
| Provider workflow | An owner configures an issue. The scheduled state machine selects discovery, quote, booking or reconciliation operations from its fixed adapter. | Live location, verified channel capabilities, authorization version, price and service window govern dispatch. Revisions and operation keys guard duplicates. Playbooks and their activity records hold the results. |
| Evidence plans and quarterly monitoring | Daily quarter job snapshots recurring issues. An owner can create a plan from evidence. A bounded model call drafts it with a deterministic fallback. Category plans may advance a persisted service simulation. | Internal tasks and simulated activity have separate records from live provider operations. |
| Procedure proposals | Owner requests improvements from procedures, directory and Google reviews. The model drafts proposals with evidence. | Owner approval applies a version or task. |
| Reviews and reputation | Six-hour sync, queued reply posting, batch sentiment, score updates, competitor snapshots and weekly digests. Reply variants, auto-reply text, sentiment, competitor discovery and digest suggestions are individual model calls. | Existing plan, queue, owner settings and cron authorization control these features. Campaign sends, alerts, score arithmetic and PDF generation are deterministic operations. |
| Channel automation | Connected YouTube sync ingests comments, classifies and drafts using channel/video knowledge. | Queue and consent control manual publishing. Automatic public publishing is disabled. |
| Team and sample tools | Owner-triggered role suggestions and hierarchy ordering use individual calls. Sample feedback analysis, chat and procedure proposals use demo data. | These tools confer no external workflow authority. |

Implementation sources include [the pilot worker](../../app/api/cron/pilot/route.ts), [provider execution](../../lib/pilot/executeRun.ts), [analysis](../../lib/pilot/analysis.ts), [conversation route](../../app/api/dashboard/assistant/route.ts), [shared model reservations](../../lib/openai.ts), [procedure proposals](../../lib/playbookAI.ts) and [channel automation](../../lib/youtubeAutomationWorker.ts).

The directory surfaces three operational systems with durable records. Other mechanisms retain their existing management pages. Custom agents require a versioned definition store, reviewed tool bindings, activation permissions and a scheduler that enforces those definitions. The directory exposes no custom code or general tool invocation endpoint.
