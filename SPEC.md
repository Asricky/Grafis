# GRAFIS — Technical implementation specification

Version 0.3 | 9 December 2026 | Companion to `PRD.md` and `DESIGN.md`

This is a proposed architecture and data contract, not deployed source code. The PRD is authoritative for product behavior. Adapt package versions to the existing repository and current stable, compatible releases; preserve the contracts below. Intake retains `Brief GenbitizenStory May.docx` mapping (§6); v0.3 adds historical Content Matrix alignment (§0A and mapping document). All source-derived choices are separated from proposed policy. No production data or actual credentials are included.

## 0A. v0.3 incremental technical contract (normative)

Baseline implementation reported in PROJECT_STATUS.md on 8–9 Dec 2026: Next.js 16.5.1, strict TS, Supabase SSR/Auth/Postgres/private Storage, nine migrations, real local E2E and RLS tests. This spec is an upgrade, not a scaffold. Inspect repository, actual package.json, `AGENTS.md`, SQL migrations, generated database types, existing routes/tests and git/worktree before changing anything. Existing database schema/code is implementation evidence; reconcile names below rather than force a rename. Retain v0.2 public behavior and tests. Add new migration numbers after current head, test upgrade of a populated local DB and clean disposable schema; no `db reset`, no destructive schema changes or credential edits on developer's running environment without permission. Use transaction/RPC and invoker-scoped queries consistent with existing RLS; update generated types, SQL tests and API validation. Explicitly preserve all old request/template/review snapshots and acceptance facts. `DESIGN.md` supersedes earlier visual direction; `docs/CONTENT_MATRIX_MAPPING.md` is workbook evidence. Remaining v0.2 spec sections are baseline; the v0.3 delta wins for scope/policy and new fields.

### A. Persistence changes (logical names, adapt existing naming)

| Entity / additive change | Suggested columns / invariants |
|---|---|
| organization_periods | id, slug, label, start/end dates (nullable until approved), active; no hardcoded cabinet calendar; existing rows nullable/unclassified. |
| work_programs | id, department_id, period_id nullable, name, kind routine/non_routine/ad_hoc, active, optional event_start/end, recurrence_note; unique normalized name per dept/period where applicable, approved aliases separately; no executable recurrence, no automatic request generation. |
| requests additions | work_program_id nullable, program_name_snapshot, format_code nullable, format_label_snapshot (or snapshot JSON equivalent), external_brief URL as typed global reference, period_id optional, policy_version_id nullable, publication_context digital/print/event/none or inferred explicit template rule; current template/brief snapshot includes new fields. Preserve existing `request_type_code`, `channel_code`, `content_kind_code`, `upload_at`, requested/agreed deadlines. First submit time is authoritative. Existing records remain nullable/legacy, not forced into new template. |
| operational_assignments | id, request_id, member_id, responsibility `content_coordinator` / `social_publisher`, assigned_by/at, ended_at; partial unique active per responsibility/request (one active coordinator and publisher each); same member may also have production assignment; active DCM/superadmin only, validate through trusted transaction. Separate from `request_assignments` to preserve one-PIC constraints and design KPI. |
| department_liaisons | department_id, member_id, effective_from/to, assigned_by, optional period; unique active default, enforce non-overlap and active identity on assignment; use existing account/department RLS. No historical PII seed. |
| request_policy_versions | id, policy_key, version_no, state draft/published, config_json allowlisted typed schema, created_by/at, published_at, effective_from, activation; one active version per period/scope, immutable published payload. Snapshot reference on first submit (nullable for pre-upgrade). |
| policy_evaluations / exceptions | request_id, policy_version_id, rule_code, outcome, actor, reason, evaluated_at, safe inputs/snapshot, exception_id; append-only; exception scope single action/rule, superadmin + reason + expiry/one-use, no auth/status override. Could reuse typed request_events/audit rather than duplicate. |
| review_decisions addition | revision_kind nullable enum design/copy/both; required for new revision decisions under v0.3, null for previous rows and approvals. Counters derive from formal decisions, not editable or independent increment. For both count once per category; old unknown separately. |
| request_publication / history | request_id unique, state not_applicable/unscheduled/scheduled/published/skipped, planned_at read from existing upload_at or synchronized in same transaction (prefer one source), actual_published_at nullable, posting_url nullable, accepted_version_id nullable, recorded_by/at, reason, row_version; current accepted version same request; publish only owner-approved COMPLETED. Append-only publication_events or typed request_events, keep corrections. Separate fulfillment context for print if approved. |
| legacy_import_batches / rows | source hash, approved period, parser version, source sheet/block/row, normalized data (private/minimized), raw status/date/identity/format labels, issue codes, resolution state, deterministic source key, row hash, unique (source hash, source row key); separate restricted staging/reporting; never manufacture auth accounts/acceptance/events or KPI. Existing legacy_import_map contract retained for future approved mapped linkage. |

Index new query columns by appropriate request status/dept/format/proker, UTC scheduled/due timestamps and active assignment responsibility; evaluate existing indexes/EXPLAIN. Foreign keys composite same-request where appropriate. Use nullable/default-safe migrations; no backfilled `COMPLETED`, `published`, role, deadline or accepted timestamps by inference. Canonical labels preserved at submitted snapshot; proker rename/deactivation cannot mutate old snapshots. New period/date-only historical data not used as live deadlines. Do not add second source of truth for planned schedule. Templates use a versioned constrained schema, extension types allowlisted, safe rich text/asset ownership/multi-select constraints; no arbitrary JS, SQL, HTML, formulas or unbounded recursive rules. For new formats, store stable `format_code` and per-option allowed kind/request/channel/unit-mode/output-strategy; extend actual existing validators/schema safely, avoid duplicate fields and preserve v1. Examples in §6.2 describe historical v1, not cap/enforcement for v0.3.

### B. Policy config and time model

Use versioned typed config (proposed default, not official):

```json
{
  "timezone": "Asia/Jakarta",
  "workingDays": [1,2,3,4,5],
  "serviceHours": {"weekday":["08:00","20:00"],"saturday":["08:00","15:00"]},
  "holidays": [],
  "rules": {
    "standardLead": {"mode":"warn","days":9,"basis":"calendar","anchor":"requested_due_at"},
    "liveReportLead": {"mode":"warn","days":7,"basis":"calendar","anchor":"coverage_date"},
    "productionTarget": {"mode":"warn","days":7,"basis":"working","from":"queued_at"},
    "feedsSlideCap": {"mode":"warn","max":7},
    "designRevisionCap": {"mode":"warn","max":2},
    "copyRevisionCap": {"mode":"warn","max":2},
    "revisionCutoff": {"mode":"warn","days":2,"basis":"calendar","anchor":"upload_at"},
    "triageResponse": {"mode":"warn","days":2,"basis":"calendar"},
    "weeklyContentCap": {"mode":"off","max":4,"scope":"department","weekStartsOn":1}
  }
}
```

ISO weekday numbering. Source ambiguity: Mon–Fri workdays but Saturday service hours; exact H-9 anchor, H+2 basis, weekly scope not confirmed. UI explicitly displays assumptions and previews rule results; no enforce activation without confirmed parameters. Use UTC timestamptz and explicit IANA TZ conversions; civil calendar dates in WIB for H-n and weeks; count business days from next eligible working day (proposed exclusive start, configurable/confirmed); preserve times for actual due date. For H-2 date cutoff, allow through end of local cutoff day by proposed default; label clearly and test midnight boundaries. If anchor absent, show not evaluable, never fake deadline. Production target is estimate, does not replace agreed due or baseline KPI. Evaluate existing unchanged elapsed dates on clarification without silently forcing new dates; changed values evaluated; keep historic policy reference. All validation on server and DB transaction for hard rules. WARN persists outcome and allows request; OFF does not reject. Serialize quota by scope/week with transaction advisory lock or equivalent; count distinct Content first submissions excluding cancelled, not slides, not repeated resubmissions; define scope before enabling. Triage response = first substantive authorized NEEDS_INFO/queue/explicit triage acknowledgement, not automated notifications or viewing; report null/unanswered, alert dedup per threshold, compute read-time or existing job runner without fake background scheduler. Store exceptions per rule with reason, enforce only current permitted operation. Revision caps use formal owner decision transaction with row lock/current version check; classify new revision decision, unknown prior rows cannot be treated as zero. If enforcement cannot determine count, require resolution/exception; never rewrite old rows. Approve action not gated by revision count/cutoff. Material copy changes remain linked new scope request, not mutation of published brief/review.

### C. Command and query delta

Adapt to actual existing command layer; no unprotected client writes or unrestricted status setter. Validate origin/session/active role, request scope, row version, typed payload and transactional audit/notifications as existing commands do. Suggested command contracts: `saveDraft/submit` accept optional proker, format, global external ref and policy snapshot; `setOperationalAssignment(request, responsibility, member, reason, expectedVersion)` (admin/superadmin per existing management permissions, enforce production PIC gate separately); `setDepartmentLiaison` (superadmin); `save/publish/activatePolicy` (superadmin; typed preview, audit); `requestRevision` (current owner, published version, category, reason); `recordPublication(request, acceptedVersion, actualAt, url, expectedVersion)` (active assigned publisher or superadmin, exact accepted version, COMPLETED, valid HTTPS link, actual time not future, no external verification claim); `correctPublication` / `skipPublication` (reason, history; no approval changes). Schedule updates use authorized deadline/schedule command with reason, notification and history; do not modify immutable submitted brief, preserve original planned upload snapshot and operational current schedule separately if editable. `deleteDraft` only own unsubmitted draft, no shared/immutable asset deletion, idempotent orphan cleanup after reference check; no cross-request deletion. Add PDF safe page count validation for actual PDF uploads (size bounded, trusted server parser and real page mapping), do not pretend page count for external Drive-only files; explicitly flag unverified. Implement constrained template controls missing in status; new unsupported extensions hidden until validation/renderer/persistence/tests work.

Queries: request list/filter server-side with AND across permitted department/status/request type/channel/Jenis/format/proker/production PIC/operational assignee/date kind/range, stable order and scoped total/aggregates under same filters. Date windows half-open in WIB→UTC; preserve pagination 15 unless deliberate change. Filter parameters validated, no dynamic arbitrary SQL or unbounded result. Calendar query only authorized requests/events; separate dateKind `design_due`, `planned_publication`, `actual_publication`, `proker_event`, not duplicate KPI; return only minimal labels/ID/time/state. Requester own; DCM submitted queue; superadmin audit/full operational data. No raw source workbook, phone/email, private assets or internal notes in calendar. Operational assignment never expands request ownership or production write rights. Workload counts unique active responsibilities by role; design KPI stays original first/accepted PIC/member snapshots, coordinator response and publisher manual records separate. CSV filtered scope/period if implemented, neutralize spreadsheet formula injection, UTC or explicitly-labelled WIB columns; keep prior full export accurately labelled until new filter export works. No named KPI exposure to DCM beyond own. Historical aggregates isolated.

### D. Workbook import and template mapping

See `docs/CONTENT_MATRIX_MAPPING.md` for exact sheet names, header blocks, validation options, raw evidence, row counts and contradictions. Implement dry-run only after P0 regression, server-only restricted input, max file/rows/zip expansion/worksheet limits, no macros/formula execution, no remote link fetching, inspect stored values/hyperlink metadata without following URLs. Flatten horizontal repeated blocks by actual header detection + known block positions; verify expected header aliases; row qualifies only with meaningful title/proker, exclude sample/placeholders, flag duplicates not auto-merge. Never infer dates from period header, parse Excel date system/cell style, mixed locale text, explicit date ranges/multiple dates and year anomalies; preserve precision/raw values; require review on ambiguity. Source key uses workbook hash/sheet/block/row, repeat upload same hash idempotent; changed workbook reconciliation needs human mapping, row position not permanent business ID. Keep staging in private tables or local report only; no automatic live request creation, fake `accepted_at`, or retroactive KPI. Approval gate for import, transactions/rollback, dry-run report, unresolved mapping blocks approved application. No production writes unless user explicitly authorizes approved batch. Original workbook and historical brief remain in ignored private input paths, never include in public assets, fixtures, logs/screenshots or external agent calls; no contact data in default seeds. Use synthetic fixture shaped like workbook to test. Do not assume matrix status Done means owner acceptance or posted; preserve raw status separately.

### E. Verification and upgrade gates

1. Capture existing screenshots and baseline commands from repo before modifying. Keep reported prior results distinct from this run. Verify actual app health; use existing .local/accounts.json privately and existing local services, do not reset passwords or reveal creds. If unavailable, report exact blocker and run non-destructive available tests. Do not `npm create` new project. Inspect actual dependencies, use existing compatible TS/Next, no broad package upgrade.
2. Visual system first, incremental shell/primitives/routes, verify core UI at 360/390/768/1280/1440 and WebKit where available. Apply supplied assets exactly. Add targeted accessibility/reduced transparency/focus tests; actual screenshot inspection and `docs/DESIGN_QA.md`.
3. Add schema/commands and feature slices: format/proker/filter → liaison/responsibility → policy preview/validation → publication/calendar → analytics/CSV. Handle nullable v1 data. Test upgrade on existing data plus clean disposable DB. Complete remaining original P0 (draft delete, PDF page count, filters, template policy) or list explicit blocker with safe fallback. Provider automation gated credentials; no fake jobs or successful Drive claims.
4. Add UAT-24–33 and domain/pgTAP/browser negative tests: wrong owner, other-request links, coordinator not production publish, publisher cannot approve, inactive member, no leak of named KPI, concurrent quota and revision/approval, historical unclassified counts, boundary dates, old snapshots. Run actual `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:db`, `npm run build`, `npm run test:e2e` if scripts available. Generate types with actual Supabase CLI command; don't overwrite code from unrelated version. Count only actual successful runs. Existing tests remain and must not be weakened.
5. Only after core gate, dry-run workbook parser/legacy staging and optional P1 annotation/Sheets. No source upload to production, no external write without authorization. Update `PROJECT_STATUS.md` in place, preserving history, list changed files/migrations/results/known blockers; merge README run instructions; don't claim deployment or human UAT. Add `docs/CONTENT_MATRIX_IMPLEMENTATION.md` describing actual mapping/assumptions and `docs/DESIGN_QA.md` screenshot evidence.

## 1. Architecture decisions

| Layer | Preferred implementation | Rationale |
|---|---|---|
| Web | Next.js App Router, TypeScript strict, Tailwind CSS | Single deployable application, responsive web UI and server endpoints |
| UI primitives | shadcn/ui or accessible equivalent, Lucide, minimal chart library if needed | Accessible building blocks, no heavy admin template |
| Authentication | Supabase Auth invite-only email/password; Google sign-in optional | Individual sessions, managed credentials and account isolation |
| Database | Supabase PostgreSQL | Relations, transactions, constraints, migrations, row-level security |
| Storage | Private Supabase Storage for preview/reference assets; Google Drive for official design archive | Reliable in-app preview without making organizational Drive public |
| Reporting | SQL queries/authorized views or RPC, CSV export; P1 Sheets one-way sync | Correct source of truth and useful reporting without dual writes |
| Hosting | Vercel or a compatible Node runtime, depending on available account | Simple deployment; confirm upload/request limits and cost before choosing |
| Local dev | Supabase CLI + Docker where available; seed fixture scripts | Persistent local database, real auth/RLS, reproducible tests |

Single repo, modular monolith. No microservices, realtime server, Redis or message broker required for P0. Use the database for integration job/outbox state; trigger bounded sync attempts from server and manual retry. A scheduler may be added where supported. Do not pretend scheduled work runs if none is configured. For P0 UI updates use fetch/revalidation on mutation, focus or explicit refresh; realtime optional later. External providers may fail without breaking core request tracking.

Database is the source of truth. Do not implement Google Sheets as an alternative production database in the same codebase. If hosted Supabase cannot be configured yet, use local Supabase or clearly marked dev-only demo. No insecure production fallback.

```mermaid
flowchart LR
  U[Requester browser] --> W[Next.js application]
  A[DCM admin browser] --> W
  S[Super admin browser] --> W
  W --> AUTH[Supabase Auth]
  W --> DB[(Postgres with RLS)]
  W --> ST[Private preview storage]
  W --> JOB[DB integration outbox]
  JOB --> DR[Google Drive adapter]
  JOB --> SH[Google Sheets adapter P1]
  DR --> GD[Organization Drive]
  SH --> GS[Reporting spreadsheet]
```

## 2. Repository blueprint

Adapt to existing code and package manager; don't overwrite unrelated work. For a fresh repo use a compact structure such as:

```text
app/
  (auth)/login/                 # sign-in and invite acceptance
  auth/callback/                # optional OAuth / password invite flow
  (workspace)/requests/         # requester list
    new/
    [id]/                       # authorized detail and review
  (workspace)/dcm/
    dashboard/
    requests/[id]/
    tasks/
    team/
  (workspace)/admin/
    overview/
    users/
    departments/
    templates/
    settings/
    audit/
    kpi/
  (workspace)/notifications/
  (workspace)/profile/
  api/                          # file, export, integration routes when needed
components/
  ui/                           # shared accessible primitives
  shell/                        # role-aware nav
  requests/                     # form, timeline, queue, status
  review/                       # version preview and decision
  team/                         # workload and assignment
  reports/                      # KPI definitions & summaries
lib/
  auth/                         # verified server session and role checks
  db/                           # typed clients; generated DB types
  domain/                       # lifecycle, deadlines, template schema, KPI definitions
  validation/
  integrations/drive/           # provider contract + manual/automated modes
  integrations/sheets/          # P1
  storage/
  audit/
  time/
supabase/
  migrations/                   # versioned schema, RLS, grants, functions, storage
  tests/                        # pgTAP permission / constraints
  seed.sql                      # non-sensitive reference data (if appropriate)
scripts/
  seed-demo.ts                  # dev-only auth accounts / scenarios
  bootstrap-superadmins.ts      # deliberate initial setup, never public route
  import-legacy.ts              # P1 after source mapping; dry-run default
  verify-env.ts
  ...
tests/
  unit/
  e2e/                          # Playwright if appropriate
  fixtures/
PRD.md
SPEC.md
PROMPT.md
docs/
  SETUP.md
  UAT.md
  INTEGRATIONS.md
  TEMPLATE_MAPPING.md
README.md
PROJECT_STATUS.md
.env.example
```

Use one primary route for each role and allow Admin/Super Admin to open own requester area. Keep shared request-detail components with permission-aware actions, not duplicated pages that diverge. Protected route layouts improve navigation, but never substitute for authorization on every read/write.

## 3. Proposed relational data model

Use UUID PKs, FK constraints and immutable server timestamps. Use snake_case identifiers. Use UTC timestamptz; convert at input/display boundaries. Use DB generated request number e.g. GRF-2026-0001 with atomic sequence or per-year counter (organizational timezone at submission). No `max(id)+1`. Allow gaps. Keep internal UUID distinct from display code. All user identity FKs point to app profiles backed by `auth.users`; deactivate instead of deleting.

| Entity | Key columns (non-exhaustive) | Constraints / behavior |
|---|---|---|
| departments | id, name, code, is_active, created_at | Unique code; DCM indicated by configuration, not guessed name |
| profiles | id = auth.users.id, email, full_name, department_id, role, is_active, created_at, updated_at | Role enum requester/dcm_admin/super_admin; only privileged account-management path mutates role/dept/active; no self-promotion |
| invitations | id, normalized_email, role, department_id, status, expires_at, invited_by | Unique pending email; no plaintext invitation secrets; rely on Supabase invite flow or secure matching; active invitation required before activation |
| templates | id, slug, name, is_active, created_at | Unique slug; deactivate not delete |
| template_versions | id, template_id, version_no, schema_json, published_at, created_by | Unique template+version; immutable after publish; whitelist field types; only published active template selectable for new drafts |
| requests | id, request_code nullable until first submit, requester_id, requester_name_snapshot, requester_email_snapshot, department_id_snapshot, department_name_snapshot, template_version_id, previous_request_id nullable, latest_submitted_brief_revision_id nullable, title, request_type_code, channel_code, content_kind_code, other_request_text, size_text, orientation_code, is_ads, upload_at, global_guidelines_doc, caption_doc, brief_json, status, requested_due_at, agreed_due_at, original_agreed_due_at, submitted_at, first_started_at, first_review_at, first_review_pic_id, accepted_at, accepted_version_id, accepted_due_at, accepted_pic_id, completion_kind, cancel_reason, row_version, created_at, updated_at | Lifecycle via trusted DB transaction; original agreed deadline set once, historical snapshots preserved. accepted_version_id and latest_submitted_brief_revision_id must belong to request; previous_request_id is a validated link to an authorized existing request (not a permission grant); completion_kind `requester_approved` by default; never set accepted state by untrusted direct mutation. |
| content_units | id, request_id, sort_order, unit_kind, title nullable, copy_doc, no_copywriting, notes_doc, extra_json, created_at | Stable UUID; unique request+position (deferrable or transactional reorder); add/duplicate/delete/reorder only DRAFT or NEEDS_INFO; copy/notes safe structured rich text, mode validated by template; at least one unit at submission |
| brief_references | id, request_id, content_unit_id nullable, asset_id nullable, external_url nullable, label, sort_order, created_at | Exactly one asset or validated HTTPS link; null unit means global; composite FK protects cross-request linkage; multiple per unit; immutable asset referenced by historical snapshots; order preserved |
| request_brief_revisions | id, request_id, revision_no, template_version_id, snapshot_json, created_by, created_at | Immutable submitted/resubmitted snapshot: metadata + labels, schedule, units, copy/notes, references, global guidelines, caption and expected deliverables. Preserve previous revisions; do not store signed URLs. Snapshot asset references retained and authorized by parent request. Unique request+revision; requests.latest_submitted_brief_revision_id updated atomically |
| brief_revision_assets | request_id, brief_revision_id, asset_id | Immutable distinct join rows for snapshot asset references; same-request composite FK, retain assets while any revision references them; includes only actual attached assets, not external links |
| request_deliverables | id, request_id, content_unit_id nullable, label, design_type, quantity, dimensions, requirements_json, sort_order | Derived transactionally at submit/resubmit: one output per slide/frame/design item, one video for Reels scene group (default); quantity=1 per expected output in P0; frozen after queue. Explicit unit association or request-level group, not independent count. Composite FK prevents cross-request references |
| request_assignments | id, request_id, member_id, assignment_role (pic/contributor), responsibility_label, assigned_by, assigned_at, ended_at | Partial unique active PIC per request; partial unique active request+member; active assignees must be DCM or permitted super admin; preserve ended rows |
| request_events | id, request_id, actor_id, event_type, from_status, to_status, summary, visibility, safe_payload_json, occurred_at | Append-only; separate public vs DCM-only history; no token or internal notes in requester timeline |
| review_versions | id, request_id, version_no, note, state (draft/published), created_by, created_at, published_at | Unique request+version_no; immutable published content and asset mappings; one active draft allowed if chosen; no partial publish |
| assets | id, request_id, uploaded_by, purpose (reference/working/review/final), storage_provider, private_object_path, drive_file_id, drive_url, filename, mime_type, byte_size, checksum optional, archive_state, created_at | Provider/path or valid link required; immutable assets when referenced by published review; metadata validated; never store signed URL; internal working assets hidden |
| version_assets | id, request_id, review_version_id, asset_id, deliverable_id, page_number nullable, sort_order | Every expected deliverable must have a reviewable asset on publish; optional 1-based page mapping for multipage PDF; same asset may map to several outputs with explicit page numbers; immutable published mappings, cross-request consistency enforced; unchanged asset reused by ID |
| review_comments | id, request_id, review_version_id, deliverable_id nullable, asset_id nullable, author_id, parent_id nullable, body, visibility (shared/internal), resolved_at/by, created_at | Plain text; same-request, same-version parent/asset/deliverable checks; if asset and deliverable both set, the exact version_assets mapping must exist; published version required for requester; separate visibility; append/read-only history as policy permits |
| review_decisions | id, request_id, review_version_id, actor_id, decision (revision/approve), reason, checklist_confirmed, decided_at | Unique review_version_id; owner only, exact current published version and IN_REVIEW; mandatory reason for revision / explicit acceptance boolean for approval |
| acceptance_members | request_id, member_id, role_at_acceptance, responsibility_snapshot, accepted_at | Unique request+member; populated atomically on owner approval; no changes after |
| annotations (P1) | id, request_id, version_id, asset_id, comment_id, author_id, shape_type, geometry_json, created_at | Valid image-only target; normalized finite numbers 0..1, bounded point count and shape types; linked to same-version comment/asset |
| notifications | id, recipient_id, request_id, type, message, read_at, created_at, event_id | Unique recipient+event+type if appropriate; own read only; create via event transaction; no confidential text for unauthorized recipient |
| audit_logs | id, actor_id, action, entity_type, entity_id, trace_id, reason, safe_before_json, safe_after_json, created_at | Append-only; super admin read; no secrets or raw tokens; distinguish audit vs public events |
| app_settings | key, safe_value_json, updated_by, updated_at | Only allowlisted public/operational config exposed; secrets remain server-side |
| integration_jobs | id, request_id, asset_id nullable, provider, operation, idempotency_key, status, attempts, next_retry_at, last_error_safe, external_id, created_at, updated_at | Unique idempotency_key; state pending/running/succeeded/failed/needs_action; retry bounded; no client direct access |
| drive_request_folders | request_id, folder_id, mode, verification_state, created_at | One stable folder mapping per request; restricted root; never duplicate on retry |
| legacy_import_map (P1) | source_key, source_row_key, request_id, import_batch_id, imported_at | Unique source+row; dry run and mapping first |

A dedicated deadline history table may be added; otherwise store old/new values in immutable typed request events. The accepted PIC and first review PIC snapshots must not be derived from current assignments. Validate state invariants with DB constraints/triggers/procedures in addition to app code.

### Relationship sketch

```mermaid
erDiagram
    DEPARTMENTS ||--o{ PROFILES : contains
    PROFILES ||--o{ REQUESTS : requests
    TEMPLATES ||--o{ TEMPLATE_VERSIONS : publishes
    TEMPLATE_VERSIONS ||--o{ REQUESTS : defines
    REQUESTS ||--o{ CONTENT_UNITS : describes
    REQUESTS ||--o{ BRIEF_REFERENCES : includes
    CONTENT_UNITS o|--o{ BRIEF_REFERENCES : references
    ASSETS o|--o{ BRIEF_REFERENCES : attaches
    REQUESTS ||--o{ REQUEST_BRIEF_REVISIONS : snapshots
    TEMPLATE_VERSIONS ||--o{ REQUEST_BRIEF_REVISIONS : preserves
    REQUEST_BRIEF_REVISIONS ||--o{ BRIEF_REVISION_ASSETS : retains
    ASSETS ||--o{ BRIEF_REVISION_ASSETS : linked_by
    CONTENT_UNITS o|--o{ REQUEST_DELIVERABLES : specifies
    REQUESTS ||--o{ REQUEST_DELIVERABLES : requires
    REQUESTS ||--o{ REQUEST_ASSIGNMENTS : assigns
    PROFILES ||--o{ REQUEST_ASSIGNMENTS : works_on
    REQUESTS ||--o{ REVIEW_VERSIONS : versions
    REQUESTS ||--o{ ASSETS : contains
    REVIEW_VERSIONS ||--o{ VERSION_ASSETS : publishes
    ASSETS ||--o{ VERSION_ASSETS : referenced_by
    REQUEST_DELIVERABLES ||--o{ VERSION_ASSETS : fulfilled_by
    REVIEW_VERSIONS ||--o{ REVIEW_COMMENTS : feedback
    REVIEW_VERSIONS ||--o| REVIEW_DECISIONS : decision
    REQUESTS ||--o{ ACCEPTANCE_MEMBERS : credits
    REQUESTS ||--o{ REQUEST_EVENTS : tracks
    REQUESTS ||--o{ INTEGRATION_JOBS : archives
    PROFILES ||--o{ NOTIFICATIONS : receives
```

### Indexes and integrity

- Index content_units(request_id, sort_order), brief_references(request_id, content_unit_id, sort_order), request_brief_revisions(request_id, revision_no), requests(upload_at), requests(request_type_code, channel_code, content_kind_code); add indexes as needed for query plans.
- Index requests(requester_id, updated_at), requests(status, agreed_due_at), requests(department_id_snapshot, submitted_at), requests(accepted_at), requests(first_review_at); assignments(member_id, ended_at), events(request_id, occurred_at), comments(review_version_id, created_at), notifications(recipient_id, read_at, created_at), integration_jobs(status, next_retry_at). Adjust from measured query plans.
- Consider partial indexes on active requests and assignments. Paginate list queries, bounded filters, stable sort and tie-breaker. Use unique constraints for version sequence, idempotent submission, decisions, integration jobs and notifications.
- Enforce at most one current expected output per unit in slide/item modes and one grouped output per request in scene mode for P0; derive quantity from actual expected outputs. Validate publish coverage and page number (positive integer, within page count when verified) rather than accepting one uploaded file as a complete seven-slide review. Never silently overwrite published assets or historical brief snapshots. Reference asset deletion requires proof no current/historical brief or review uses it; cleanup only genuinely unreferenced staged assets.
- For each lifecycle command, use transaction with row lock (`FOR UPDATE`) and expected row/version check; generate sequence and snapshots, event, notification and outbox atomically. Return conflict for stale tab, not last-write-wins. Keep external network calls outside DB transaction. Do not mark archive as successful until provider confirmation.

## 4. Authorization and data visibility

1. Invite/allowlist only. Disable open signup or ensure any newly authenticated identity without matched active profile has zero app access and is rejected by every protected path. Onboarding binds verified email to invitation server-side; prevent email collision and double claim. Do not trust an email-domain check or raw OAuth/user metadata for roles. Google user sign-in is separate from archive credential.
2. Use verified Supabase SSR auth on server. Re-read active role/profile for privileged commands; inactive account immediately loses app permissions including DB/storage. If supported, invalidate sessions when disabled. Browser redirects are UX only.
3. Enable RLS and explicit grants on all exposed tables. Default deny anon. Request owner may read own draft/submitted; admins can read submitted requests, not another user's draft. Requester cannot read internal events/comments/working files; protect dependent tables by parent permission and visibility, not only request id. Content units, references and submitted brief revisions follow request visibility; another requester cannot read any row or resolve its assets. Use latest submitted snapshot for DCM view while NEEDS_INFO edits are in progress, not unsent private draft changes. DCM must not read staged reference assets from unsent edits: authorize reference access through submitted snapshot joins or authorized current owner draft access, not merely by asset purpose. Enforce direct API/RLS restrictions or expose only scoped projections/commands. Expose requester email to authorized DCM handling the submitted brief, not global contact directory. Implement projections/RPC and policy checks for draft vs submitted revision isolation. Public profile projections expose only names/role as needed, not private email list. User can access visible PIC names without granting broad profile read.
4. Prevent direct mutations of status/role/deadline/assignments/version/acceptance/audit and other protected columns. Revoke broad INSERT/UPDATE/DELETE grants where appropriate and expose narrowly scoped DB RPC or authenticated server transactions. RLS alone is not column authorization. If using `SECURITY DEFINER` functions, use fixed/empty search_path, schema-qualify objects, revoke default PUBLIC execute, grant only intended roles, verify `auth.uid()` and active role inside function, and test all negative paths. Never expose service role/secret keys client-side. Use privileged key only for deliberate server-only onboarding or provider operations after authorization.
5. Any object download/preview endpoint checks current viewer, request and publication visibility before minting short-lived signed URL. Private bucket paths by request UUID and asset UUID; no trusted arbitrary client path. Signed URLs expire quickly (proposed 5 minutes), not persisted. Validate mime/size, safe filename, magic bytes where appropriate, and allowlisted HTTPS reference URLs. Do not fetch arbitrary user URLs server-side (SSRF risk). No HTML/SVG inline preview, no public bucket. Use authorized upload URLs or direct-to-private-storage to avoid host request-size bottleneck; verify final metadata and orphan cleanup. Define configurable limits (proposed 10 MB preview/reference image, 25 MB PDF, larger/native assets use approved Drive flow); verify service quotas, never silently truncate.
6. DCM admins can triage all submitted requests. After queueing, PIC/super admin can reassign and publish; assigned contributors can start and stage assets. Requester approval is based on ownership, not account role. An admin who submitted a request cannot bypass lifecycle as requester; owner-only acceptance and all applicable rules still hold. Super admin override if supported is separate from normal approval and logged/excluded from metrics. Last super admin protection must be atomic (lock/config transaction) not just UI count.
7. Logs, secrets, connection error details, internal notes and exports restricted. CSV injection protection; no private data in test fixtures. Rate-limit login and state-changing routes as appropriate, reject malformed inputs, escape text rendering, set secure cookie/CSRF controls appropriate to framework, no arbitrary redirects or public data endpoints.

### RLS test matrix minimum

| Actor | Own request | Other request | Internal notes | Working assets | Protected mutations |
|---|---|---|---|---|---|
| Anonymous | Deny | Deny | Deny | Deny | Deny |
| Active requester A | Own draft and submitted | Deny even same dept | Deny | Deny | Own permitted commands only |
| Unassigned DCM admin | Own requests + submitted queue | Submitted read | Read | Read authorized submitted working assets | Triage only, no production/publish |
| Assigned contributor | Assigned submitted | Submitted read | Read | Stage assigned assets | Start/stage/comment; no publish or approve others |
| Assigned PIC | Assigned submitted | Submitted read | Read | Stage assigned assets | Assigned production/publish/reassign |
| Super admin | Own + submitted | Submitted read | Read | Read | Admin operations with explicit lifecycle gates |
| Inactive profile | Deny | Deny | Deny | Deny | Deny |

Test both application APIs and direct Supabase requests for reads/writes (including storage). Verify all cross-request FK combinations, role escalation, stale version, concurrent decisions, last-admin constraint and KPI access.

## 5. Domain commands / API contracts

Implementation may use Next.js server actions, route handlers or DB RPC as appropriate; names below describe semantic commands rather than mandatory REST endpoints. Use Zod/typed schemas at boundaries; DB constraints still apply. Return standardized safe errors and trace ID, e.g. `{ code, message, fieldErrors?, traceId? }`. Map validation→400/422, unauthenticated→401, denied→403 or 404 to avoid existence leak, stale version→409, integration failure→explicit needs-action state.

| Command | Input / contract |
|---|---|
| createDraft | templateVersionId; authenticated active owner; one new draft |
| saveDraft | requestId, expectedRowVersion, typed metadata, global guidelines/caption docs, ordered units with stable UUIDs, references, extension fields; partial validation permits incomplete draft, ownership and cross-request checks always enforced; atomic save/reorder |
| submitRequest | requestId, expectedRowVersion, idempotencyKey; validate full schema, conditional fields, dates, references and at least one unit; derive expected outputs, create immutable brief revision, allocate code once; create event + notify DCM |
| requestClarification | requestId, expectedRowVersion, reason; DCM, SUBMITTED only |
| resubmitRequest | requestId, expectedRowVersion; owner, NEEDS_INFO only; preserve code/template, validate per PRD (unchanged elapsed dates allowed with warning), derive expected outputs and capture next brief revision |
| queueRequest | requestId, expectedRowVersion, picId, contributorIds, agreedDueAt, reason if different or after upload schedule; DCM triage, notify owner of schedule conflict |
| changeAssignment | requestId, expectedRowVersion, picId, contributors, reason; eligible active actors, preserve previous assignment records |
| updateDeadline | requestId, expectedRowVersion, agreedDueAt, reason; PIC/super admin for active queued requests; explicit warning/reason if after upload schedule; notify owner, preserve baseline |
| startWork | requestId, expectedRowVersion; assigned actor; QUEUED or REVISION_REQUESTED; set first_started_at only once |
| registerAsset | requestId, purpose, storage/drive metadata; owner for references in editable states; assigned team for working; verify ownership and file metadata |
| createReviewDraft / publishReview | requestId, expectedRowVersion, versionId, complete version assets with deliverable coverage and optional PDF page mapping, note; PIC/super admin publishes only from IN_PROGRESS; reject missing outputs; set first review snapshot and enqueue archive jobs as configured |
| addComment | requestId, versionId, deliverableId optional, assetId optional, body, visibility, parentId optional; enforce exact linkage, requester only shared published review |
| decideReview | requestId, versionId, expectedRowVersion, decision, reason or checked; owner only; latest published version in IN_REVIEW; transaction prevents both outcomes |
| cancelRequest | requestId, expectedRowVersion, reason; authorized states/actors per PRD |
| issuePreview | assetId; validate request membership, visibility, bucket path; short expiry, no caching in public scope |
| listRequests | authorized scope, search, filters, pagination; no internal fields for requester |
| listNotifications / markRead | recipient scoped to auth uid |
| getWorkload / getKpi / exportReport | period + filters; workload DCM-wide, personal KPI, named all-member KPI super admin only |
| manageUser / publishTemplate / updateSettings | super admin; audit, validation, protected last-super-admin invariant |
| retryArchive | super admin or permitted PIC for request; bounded idempotent retry, verify ownership; no arbitrary file IDs or external URLs to fetch |

Notifications derive from events: new request (DCM active admins; batch noise reduction optional), clarification, assignment/reassignment (affected members + owner when relevant), deadline change, published version, shared feedback (owner/assigned team excluding actor), review decision, cancellation. Use event id for dedup. Do not notify requester of internal-only comments. Keep notification payload minimal; fetch authorized details at open.

## 6. Source mapping, template schema and content builder

### 6.1 Source-to-system mapping (authoritative for initial seed)

Source: `Brief GenbitizenStory May.docx`, 7 pages, 3 main tables. The Word package includes five dropdown content controls with the option values below; the rendered sample shows Feeds, IG genbi_telU, Content, Potrait and No selected. Source page 1 marks Size & Orientation mandatory for physical content. Pages 2–7 contain 7 slide rows under The Content with mixed-format copy, notes, hyperlinks and embedded images. Caption follows on page 7. Nine inline images occur in The Content (multiple in some slide notes). These observations justify the repeated-unit/attachment model. Source text, people, source URLs and images are not distributed as demo fixtures.

| Source field | Storage key | Seed options / treatment |
|---|---|---|
| JUDUL | requests.title | Text, required |
| PIC | requester_name_snapshot, requester_id | Profile name auto-derived; requester PIC, NOT assignment |
| EMAIL | requester_email_snapshot | Verified profile email auto-derived; no sample default (source has an apparent email typo) |
| Request | request_type_code | `feeds` → Feeds; `reels` → Reels; `story` → Story; `vbg` → VBG; `cue_card_poster` → Cue Card/Poster; `physical` → Physical; `others` → Others |
| CHANNEL | channel_code | `ig_genbi_telu` → IG genbi_telU; `website` → Website; `physical` → Physical |
| Jenis | content_kind_code | `content` → Content; `non_content` → Non-Content |
| SIZE | size_text | Physical required; source sample size is '-' (not a valid physical dimension). Do not prefill '-'. Preserve user units, validate meaningful nonblank size when required; optional numeric format extension later. |
| ORIENTATION | orientation_code | `portrait` → Portrait (source label `Potrait`); `landscape` → Landscape |
| ADS | is_ads | `true` → Yes; `false` → No; null while unselected draft; explicit boolean required at submit |
| UPLOAD DATE & TIME (WIB) | upload_at | Planned publication, local input Asia/Jakarta, convert to UTC timestamptz; original sample 27 May 2025 16:00 WIB = 09:00Z (historical only) |
| Slides | content_units.id, sort_order, unit_kind | Repeatable ordered rows; derived ordinal; not fixed to 7 |
| Copywriting | content_units.copy_doc | Safe structured rich text; preserve paragraphs, list, emphasis, links and Unicode |
| Notes/Referensi | content_units.notes_doc + brief_references | Rich notes, multiple labeled external links and attached reference images per unit |
| CAPTION | requests.caption_doc | Overall publication copy, paragraphs, emoji and hashtags, not a deliverable |
| Department, deadline | department snapshots, requested_due_at, agreed_due_at | GRAFIS additions, separately tracked from upload_at |
| Global guidelines | global_guidelines_doc + global brief_references | GRAFIS addition to reduce repeated logo/layout directions; no hard-coded Arcadia logo requirements |
| Others description, optional unit-specific details | other_request_text, content_units.extra_json, brief_json | GRAFIS additions, safe template-defined extensions |

### 6.2 Constrained template schema v1

Seed one active template `content-request` with published version 1. This source-aligned seed replaces provisional Poster/Carousel templates; Request type is a field, not a separate account role or mandatory extra template selector. Example canonical template config below; validate against a typed schema and the PRD. Codes are stable strings, not database enum values for options that super admin can extend. Preserve source label and display label where different. Code `physical` in request type is distinct from `physical` in channel.

```json
{
  "schemaVersion": 1,
  "slug": "content-request",
  "name": "Content Request",
  "sections": ["informasi_konten", "detail_konten", "the_content", "caption"],
  "options": {
    "request_type_code": [
      {"value":"feeds","label":"Feeds"},
      {"value":"reels","label":"Reels"},
      {"value":"story","label":"Story"},
      {"value":"vbg","label":"VBG"},
      {"value":"cue_card_poster","label":"Cue Card/Poster"},
      {"value":"physical","label":"Physical"},
      {"value":"others","label":"Others"}
    ],
    "channel_code": [
      {"value":"ig_genbi_telu","label":"IG genbi_telU"},
      {"value":"website","label":"Website"},
      {"value":"physical","label":"Physical"}
    ],
    "content_kind_code": [
      {"value":"content","label":"Content"},
      {"value":"non_content","label":"Non-Content"}
    ],
    "orientation_code": [
      {"value":"portrait","label":"Portrait","sourceLabel":"Potrait"},
      {"value":"landscape","label":"Landscape"}
    ],
    "is_ads": [{"value":true,"label":"Yes"},{"value":false,"label":"No"}]
  },
  "required": ["title","request_type_code","channel_code","content_kind_code","is_ads","requested_due_at"],
  "rules": [
    {"when":{"any":[{"field":"request_type_code","eq":"physical"},{"field":"channel_code","eq":"physical"}]},"require":["size_text","orientation_code"]},
    {"when":{"field":"request_type_code","eq":"others"},"require":["other_request_text"]},
    {"when":{"all":[{"field":"content_kind_code","eq":"content"},{"field":"channel_code","neq":"physical"},{"field":"request_type_code","neq":"physical"}]},"require":["upload_at"]},
    {"when":{"field":"content_kind_code","eq":"non_content"},"hide":["caption_doc"]}
  ],
  "unitModes": {
    "feeds":"slide","story":"frame","reels":"scene",
    "vbg":"item","cue_card_poster":"item","physical":"item","others":"item"
  },
  "unitLimits":{"min":1,"max":50},
  "extensionFields": []
}
```

Unit modes, cap (50 proposed, configurable within safe hard limit), required flags other than physical instruction, and publication/caption policies are proposed defaults; only Feeds is evidenced by the example. Additional codes require an explicit safe unit mode and review-output strategy. `is_ads` boolean `false` is a valid selected value, not empty. Unselected draft fields nullable. Common metadata, guidelines and caption are typed columns; `brief_json` is only for safe extensions, not duplicate sources of truth. `copy_doc` and `notes_doc` live on units, not flattened into one field. No user-entered slide count independent of persisted units. Extend only through safe fields (text, textarea/richtext, number, date, single/multi-select, URL, asset reference), limited conditional operators `eq`, `neq`, `any`, `all` with bounded depth, whitelist field names. Required physical size/orientation is an invariant of the initial template; super admin can version future policy explicitly. Validate template definitions and every submitted request server-side; conditional required/hidden state derived on server, not client supplied. Hidden fields not used for downstream render/validation; retain unsaved values locally if user switches types, ask before discarding populated fields at save. Do not allow executable formula, arbitrary HTML/JS, recursive user-defined logic or unbounded schemas. Old published versions immutable; snapshot code+label at submission so option label changes never rewrite history. New requests use active version; needs-info uses original version; deactivated draft must choose an active template and confirm migration before initial submit.

### 6.3 Content unit persistence and safe rich text

`saveDraft` receives one validated aggregate (metadata, ordered units, reference relations, global guideline/caption docs, extension values, expected row version). Persist in one transaction. Client assigns UUIDs for new units, server verifies uniqueness and ownership. Duplicate generates a new unit UUID + new reference rows; may reference same immutable request-owned asset. Sort order derived from submitted ordered UUID array, contiguous 1..N; no identity based on index. Delete only in editable state and confirm if nonempty. Soft-retain referenced asset versions; do not cascade delete into old brief snapshots. Reordering cannot change reference associations. Reject cross-request IDs even if guessed, duplicate unit IDs/positions and invalid kind. Uploaded assets need finalized metadata before submission. On initial submit/resubmit persist full brief snapshot with unit order and immutable asset IDs, matching brief_revision_assets rows and latest_submitted_brief_revision_id; derive expected outputs from the new units. During editable NEEDS_INFO, use snapshots for the submitted scope; remove obsolete current deliverables before deleting their units (no review versions exist before queue). Never store ephemeral signed URLs. While NEEDS_INFO edits are unsent, DCM reads last submitted snapshot (not mutable current form). Freeze units and deliverables once queued; request scope changes after queue create linked request in P0.

Use structured editor JSON, e.g. bounded ProseMirror/Tiptap-compatible document or equivalent, with allowlisted nodes `doc`, `paragraph`, `text`, `hardBreak`, `bulletList`, `orderedList`, `listItem` and marks `bold`, `italic`, `link`. Optional heading only if implemented safely and tested. Reject unknown node/mark/attributes, javascript/data/file URLs, embedded scripts/HTML, remote image nodes and arbitrary CSS. Render using escaped components; sanitize paste to supported structure. `link.href` must be HTTPS (plus safe text label); attachments handled via references, never raw iframe. Plain text export/copy preserves paragraphs/list order, emoji, hashtags and links. No automatic rewriting or truncation. Proposed limits: 20,000 characters each copy/notes document, 10,000 caption/global guidelines each, bounded JSON bytes/depth and 20 references per unit or global group; show actionable error. Configure upload limits per §4. Avoid logging copy or private links in errors.

Example safe synthetic unit (not actual content/person from source):

```json
{
  "id":"<new-unit-uuid>",
  "unit_kind":"slide",
  "sort_order":1,
  "title":"Cover",
  "no_copywriting":false,
  "copy_doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Cerita Inspiratif","marks":[{"type":"bold"}]}]}]},
  "notes_doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Gunakan foto utama dan judul yang mudah dibaca."}]}]},
  "extra_json":{},
  "references":[{"label":"Referensi layout","external_url":"https://example.com/reference"}]
}
```

At submit require a nonempty copy document OR explicit `no_copywriting=true` plus meaningful notes or a valid reference. Empty document/whitespace not meaningful. For Reels scene mode optionally store `duration_seconds`/`timestamp_hint` in validated extension schema; no unsupported mandatory script field. Derive one video deliverable across scenes, versus one deliverable per slide/frame/item. Use immutable expected outputs and version_assets mapping; allow batch upload only if user explicitly maps files to outputs, not filename guessing. Support one multipage PDF with explicit per-output page_number and secure PDF download if safe preview unavailable. P0 per-output review/comment plus whole-version approval; version publication rejects incomplete mapping. Reference images are never mistaken for review assets. Caption and global guidelines are brief metadata, not extra expected deliverables.

### 6.4 Scheduling, source verification and future mapping

Convert planned publication input from Asia/Jakarta (always WIB when labelled WIB). Display explicitly; design deadlines default Asia/Jakarta, UTC persisted. On initial submit require future requested deadline and, when present, future upload_at; requested_due_at <= upload_at. For needs-info resubmission retain unchanged elapsed dates with warning; changed values must pass current validation. Queue/updateDeadline after upload_at requires explicit reason and notification, not silent schedule shift. Preserve original agreed deadline and use only design deadline fields for KPI. Ads/Upload Date do not imply automated publishing. v0.3 adds separately authorized manual publication tracking (see §0A).

`docs/TEMPLATE_MAPPING.md` is an implementation deliverable for Codex: copy source mapping in §6.1, confirm extracted options, note one sample limitation and proposed rules, document any future differences. Source DOCX may be attached to Codex privately for cross-check but is not needed to implement this explicit mapping. Do not request it again as a blocker or copy real contact details/references into Git. When more actual templates, forms or Sheets arrive, compare exact field labels/options/required rules, record deltas, publish a new template version, keep v1 unchanged. Legacy import remains P1 (workbook sample now supplied): dry-run row mapping, timezone/status conversion, identify missing identities, duplicate source keys, invalid URLs and historical timestamps; no silent fabrication or production import without approval. The historical date and cabinet identity are not runtime defaults.

## 7. Google Drive integration

### 7.1 Two supported modes

**Manual link mode (always available P0):** PIC or permitted contributor registers valid organization-approved Drive file/folder link, attaches an in-app preview when possible, records metadata and access status. For unpublished working assets, only DCM sees the links. Requesters see links for published assets or final output only. UI explains “Akses Drive belum diverifikasi” if credentials unavailable. Never mark verified by mere link syntax. PIC checks access using actual authorized requester or validated permission check; record actor/time and distinguish manual confirmation from API verification. Core state can progress with private preview or authorized link; final version must have intended archive target/link or explicit pending archive task and warning.

**Automated Drive mode:** configure organization-owned credential on server. Prefer Google Workspace Shared Drive if available, with least-privileged service account and `supportsAllDrives` where required. Service accounts cannot own files or use personal My Drive storage quota; do not assume a shared My Drive folder is sufficient. If no Shared Drive, dedicated organization account OAuth with offline access, narrow `drive.file` scope where appropriate, app-created or explicitly authorized files/folders, encrypted refresh token held server-side. Do not request broad Drive scopes unnecessarily. Verify actual root/role, OAuth consent configuration and provider limits. If no approved credential, manual mode remains explicitly visible; never silently create dummy folders.

### 7.2 Archive folder strategy (proposed)

```text
GRAFIS/
  2026/
    12/
      GRF-2026-0001 - Poster GenBI Gathering/
        01_Brief_References/
        02_Working_Files/
        03_Review/
          V01/
          V02/
        04_Final/
```

Use code plus sanitized, bounded title; folder date based on first submission in organizational timezone. Store stable folder IDs; no duplicate folders on title change or retry. Keep working folders restricted to DCM; do not grant requester access to parent if inherited permissions would expose other content. Prefer restricted asset-specific or review/final subfolder grants to verified owner email if compatible with organization policy, or approved private app preview. Do not create public permissions as workaround. If inherited Shared Drive permissions prevent isolation, choose a separate restricted hierarchy or use app-only previews and admin-managed Drive access. Test with separate DCM and requester accounts. Final archive may reuse/copy immutable approved version into Final; link only correct accepted version; avoid moving a review file if history would break. For large native design files use direct approved Drive upload/link rather than passing through small serverless upload body.

### 7.3 Provider contract and failure semantics

```ts
interface DriveArchiveProvider {
  mode: 'manual' | 'shared_drive' | 'oauth';
  checkConnection(): Promise<ConnectionResult>;
  ensureRequestFolder(input: FolderInput): Promise<FolderResult>;
  archiveAsset(input: ArchiveAssetInput): Promise<ArchiveResult>;
  inspectAsset(input: AuthorizedAssetInput): Promise<InspectionResult>;
  ensureApprovedAccess(input: AccessInput): Promise<AccessResult>;
}
```

Provider results must distinguish unsupported, pending, verified, failed and success. Store provider file/folder IDs, restricted link returned by provider, verification timestamp, safe error and retry state. Do not use external URL as filesystem path. For archive uploads, choose resumable upload if appropriate; read from authorized stored asset, validate checksums/size where possible. Idempotency: per request folder and per immutable asset/archive destination, store operation key with DB job row; use provider appProperties/known ID or supported pre-generated ID for lookup on retry; handle success-then-timeout without duplicates. Use bounded retries with exponential backoff for retryable 429/5xx; permission/auth/quota issues need action; no unbounded loops. Surface failure independently of design status.

- On request submission optionally enqueue folder creation; no blocking UX if provider offline. Archive structured brief and owned reference assets under `01_Brief_References` (global + per-unit stable identifiers/labels). External links remain labelled references; do not automatically copy external photos/Drive URLs or change their permissions. Private working assets remain DCM-only. Store metadata and immutable IDs; avoid duplicating real files just because a unit is duplicated.
- On publish enqueue review archive (if provider configured). Do not depend on Drive for preview access when private preview is ready.
- On acceptance enqueue final archive and permission verification. Acceptance is immutable and separate from archive status. Show “Selesai — Arsip Drive pending” until final archive succeeds. Super admin monitors failed jobs and can retry.
- Credentials are not required for local development. Manual mode supports actual user-provided links, not fake success. A test double may only run in unit/integration test or clearly marked dev mode.

Official setup references: https://developers.google.com/workspace/drive/api/guides/about-shareddrives ; https://developers.google.com/workspace/drive/api/guides/handle-errors ; https://developers.google.com/workspace/drive/api/guides/api-specific-auth ; https://developers.google.com/workspace/drive/api/guides/manage-downloads

## 8. Google Sheets reporting (P1)

CSV is required for P0. Optional adapter exports non-sensitive data to approved spreadsheet with named tabs `Requests`, `Workload`, `KPI`, `Sync_Metadata`. Include separate Request type, Channel, Jenis, planned upload date/time (WIB), requested/agreed design deadline, status, expected output count and PIC DCM in approved request report; never export rich copy/reference URLs by default. Use stable request UUID/code and upsert, or replace a bounded controlled report range with a full snapshot. Never rely on row index as identity. Write raw values or neutralize formula injection. Separate reporting from legacy import; do not pull spreadsheet edits back into operational state. Limit columns to approved fields; no access tokens, private internal notes, signed preview URLs, or private user contact details. Share report only with super admins unless an explicit aggregate/operational report is defined for DCM. If no credential configured, CSV still works. Sync job logs last successful run, row count, safe error and retry; no silent failure. If scheduled sync is not set up, label manual sync accurately.

## 9. KPI implementation contract

Use authoritative request timestamps and history, not UI counts or current assignment for historical credit. Return numerator, denominator, computed rate or null, metric cohort, period start/end and timezone. Store first_review_pic_id at first publication and acceptance membership snapshot when accepting. Query periods half-open [start,end), convert from Asia/Jakarta/configured zone to UTC. Do not count draft or cancelled as completed. Exclude admin overrides from owner-approved completions. A request can credit one PIC and multiple contributors; use distinct request IDs for team totals and distinct request/member for participation. Report first delivery against original agreed design deadline, separately revised-deadline and final completion; planned publication upload_at is never substituted for a design deadline. One request counts once regardless of 7 slides; expected output count is contextual workload, not an arbitrary performance weight; first turnaround median not average. Compute waiting time from IN_REVIEW entry/exit events. Cohort and actor attribution must be visible. No ranking by revision count or made-up score.

Create deterministic KPI fixtures including:
- R1 first review before original due, accepted after due due to requester review; first PIC A, accepted PIC B, contributor C.
- R2 first review late, accepted before revised due; same PIC A, contributor C; two formal revision decisions.
- R3 cancelled; no completed credit; R4 active overdue; R5 historical inactive member still credited; R6 draft excluded; R7 no first delivery in period.
- Assert unique team totals, transfers, role snapshots, period boundary, denominator zero, and named KPI permission scope. Use SQL views only with invoker/RLS semantics where supported or authorized RPC; do not expose unrestricted aggregation view.

## 10. Setup / configuration contract

Example environment keys (actual chosen SDK/config names documented in README):

```dotenv
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
# server-only; privileged bootstrap/invite only, never NEXT_PUBLIC
SUPABASE_SECRET_KEY=
# optional legacy service-role key if required by installed SDK
SUPABASE_SERVICE_ROLE_KEY=
APP_TIMEZONE=Asia/Jakarta
DRIVE_MODE=manual
GOOGLE_DRIVE_ROOT_FOLDER_ID=
GOOGLE_DRIVE_SHARED_DRIVE_ID=
# Shared Drive: use secure service-account credential / workload identity
GOOGLE_SERVICE_ACCOUNT_CREDENTIALS=
# OAuth mode: organization-authorized OAuth client and encrypted token storage
GOOGLE_OAUTH_CLIENT_ID=
GOOGLE_OAUTH_CLIENT_SECRET=
GOOGLE_OAUTH_REDIRECT_URI=
GOOGLE_TOKEN_ENCRYPTION_KEY=
# P1
GOOGLE_SHEETS_REPORT_ID=
# bootstrap explicit addresses, not user-facing registration
BOOTSTRAP_SUPER_ADMIN_EMAILS=
```

Only public Supabase connection/publishable key can be client exposed; do not put secret, service account JSON, refresh token, encryption key, or admin credentials into tracked `.env.example`. Use placeholders, environment verification, and secure secrets manager as appropriate. Document local Supabase keys (not production) obtained from CLI; do not hard-code shared passwords. Seed script must refuse production URL/flag and generate or accept test credentials via env/explicit dev-only flag, output local setup instructions. Never seed 18 real identities without roster. Use synthetic DCM users 01–18 and two superadmins only in local dev/test; sample requesters from fictional departments.

Bootstrap: create local/hosted Supabase, run migrations, invite/create two verified super admins using protected setup script (idempotent, no public bootstrap endpoint). Configure email invites and redirects, optional Google OAuth separately. Seed demo locally, verify access controls, configure Drive root only after permission validation, run UAT. Set production URL and redirect allowlist, test email/auth, restore/backups, monitoring and handover docs. Keep staging separate. Deployment may require external account action; don't claim complete without proof.

## 11. Implementation phases and definition of done

1. **Foundation:** repository audit, docs, design tokens, responsive shell, auth, schema/migrations and RLS tests. Seed local fixture accounts.
2. **Request vertical slice:** source-aligned dropdowns, structured repeatable unit builder, rich copy/notes, multi-reference images/links, global guidelines, caption, draft persistence, full validation, brief snapshot, submit, queue and details, clarification, assignment and separate publication/design deadlines. Verify 7-unit synthetic Feeds scenario and physical conditional form. Run end-to-end with real local persistence.
3. **Review vertical slice:** asset handling, private preview, complete output mapping, per-output version comments, publish version, revision and whole-version approval, notifications. Race/stale and cross-role tests. Manual Drive mode and archive status.
4. **Team and management:** workload, KPI, CSV, super admin users/departments/templates/settings/audit. Verify snapshot metrics and disabled-account behavior.
5. **Drive automation:** adapter, outbox, idempotency and restricted access, sandbox/test fixture. Live only when credentials provided; otherwise report explicit integration blocker and working manual mode.
6. **P1 after P0:** image annotations, Sheets reporting, legacy import after source validation and explicit approval, optional reminders. Do not let optional work delay a working P0.
7. **QA and handoff:** typecheck, lint, unit tests, DB tests, E2E, build; run if environment allows, report commands/results accurately. Browser at 360/390, 768 and 1280/1440 px; screenshots if browser tool available, no clipping, keyboard focus, real data states, error handling. Security negative tests mandatory. Verify migrations from blank local DB and README setup on clean environment. Update `PROJECT_STATUS.md` and UAT evidence.

Definition of done: local functional flow from structured seven-unit synthetic Feeds submission to final approval survives refresh; UAT-17–23 verify exact source options, rich text and reference roundtrip, physical rules, separate deadlines, brief snapshots, complete output coverage and safe rendering; authorized DCM assignment/version/review; two super admin roles and reporting; no cross-request leakage; migrations and seed reproducible; manual Drive fallback usable; automation tested or explicitly pending; no fake interactive controls, placeholder charts or silent mock persistence in production; docs and known blockers up to date.


### v0.3 precedence note

§0A governs incremental upgrade, new data/commands, policy, calendar and publication. Older repository blueprint and phases describe v0.2 baseline; never reinitialize existing repo. Existing actual schema and migrations must be inspected. Historical template v1 remains immutable; only new template version receives Content Matrix fields. `DESIGN.md` governs visual implementation.
