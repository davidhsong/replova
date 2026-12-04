# Business knowledge

Owners open **Business knowledge** in the dashboard to search source names, filter by category, inspect canonical records and add operating guidance. Workspace identity and active locations come from the verified server session. The directory links directly to the existing roster, responsibilities, location dashboard, Playbooks and procedure library. Procedure citations open immutable procedure snapshots. Channel-specific reply knowledge remains in its channel scope.

## Authorship and availability

Manual entries and UTF-8 plain-text imports support business facts, policies, training guidance, approved communications and operational guardrails. The server validates the extension, decoded contents and 32 KiB limit. Import is synchronous. Successful imports immediately expose a readable preview and their approval state. Raw files are discarded after decoding. Owners can select a workspace or a single active location. Location scope is fixed for each source. To move guidance, archive it and create a source with the new scope.

Every edit, replacement, approval and archive appends a version. The server checks the expected revision, workspace, owner and location before writing. Replacing an approved version with a draft immediately withdraws it from new retrievals. A historical citation can still open the exact version and shows its superseded status.

## Grounding

The assistant and corrective-plan builder retrieve bounded matches from current, approved, effective sources and active procedures. A single-location request can use workspace and location guidance. A multi-location request uses shared guidance. Each match carries a stable source ID, version, verbatim passage and source link. A saved turn or plan keeps its own references. Recommendations remain subject to the existing workflow approval and provider authorization checks. Documents cannot grant execution privileges.

Different current bodies assigned to the same operating topic in overlapping scopes are conservatively flagged for owner review. Expired, archived, future and draft versions are excluded. Exact topic matching cannot identify every semantic contradiction. Feedback and earlier answers are historical evidence. Live staffing schedules, OCR, PDF or Office import, semantic indexing and external document synchronization require additional integrations. Team roles and responsibilities are read from the canonical directory. Written guardrails guide recommendations; enforceable provider limits remain in the workflow.

Apply [migration 063](../../supabase/migrations/063_operating_knowledge.sql) before deploying the application. Run the isolated browser and database suite with `node tests/local/pilot.local.mjs --unified-workspace --business-knowledge` and the repository's local pilot dependencies.
