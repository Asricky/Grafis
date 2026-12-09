# Eskalasi v0.3 implementation evidence

9 December 2026. This describes the implemented local application. The historical mapping in `CONTENT_MATRIX_MAPPING.md` remains source evidence, not an active cabinet policy. Existing records and credentials were retained; no reset, reseed, password change, production import or external publication was performed during this upgrade.

## Implemented mapping

| Source concept | Application implementation |
|---|---|
| 13 format choices | `content_formats` stores the exact labels and stable codes from the mapping. A new template version enables Format, TikTok and Live Report while retaining old template versions. Compatibility is validated inside the command transaction. Single Feed requires one unit; video scenes produce one output. Banner and certificate do not automatically imply printing. |
| Program Kerja | Department-scoped catalog with routine/non-routine/ad hoc, optional period, event date and recurrence note. No historical proker/roster was seeded. Submitted program and format labels are server-derived snapshots; renaming a catalog item does not rewrite submitted briefs. |
| External brief | Optional HTTPS reference, separate from structured rich brief and per-unit references. No automatic remote access or conversion to accepted artwork. |
| PJ Content / PJ Sosmed | Separate operational assignments and handoff history. Configured active department liaison is assigned on new submissions. These duties confer no production-publish or owner-approval rights. Design PIC/contributor assignments and KPI snapshots retain their previous meaning. |
| Historical request rules | Immutable published policy versions; snapshot reference on first submission. Default WARN for historical thresholds, weekly cap OFF. ENFORCE publication requires explicit current-cabinet confirmation and audit. In-flight pre-upgrade requests with no policy version are grandfathered. |
| Revision categories | New formal decisions use design/copy/both. Both counts once per category; old null classifications remain unknown. Comments do not increment formal counters. Current-version/row locks and owner approval remain mandatory. |
| Posting | Separate manual publication state, accepted-version check, actual WIB timestamp and HTTPS URL. Only current publisher or superadmin records publication after owner acceptance. Corrections/rescheduling retain history and do not rewrite brief or design baseline. Non-content defaults to not applicable. |
| Calendar | Authorized month and agenda views with separate design deadline, planned post/print and actual manual publication. Program filter uses the same authorized server request scope. Dates are displayed in WIB; agenda is sorted by instant. No proker-event generation or social posting service. |
| Reporting | Server `request_summary` groups the entire filtered authorized submitted set by kind, format, department, proker or WIB submission month. Manual publication counts remain separate from design completion and KPI. Operational workload reports coordinator and publisher duties separately; DCM cannot see peers' named published counts. |

Advanced filters cover department, Request, Channel, Jenis, Format, Proker, design PIC, operational assignee and design/planned/actual date ranges. Counts and 15-row pages use the same server predicates. Superadmin overview CSV carries current filters, excludes drafts, labels timestamp columns UTC and neutralizes formula injection. CSV does not imply Google verification or a KPI acceptance event.

## Policy and safety details

Civil day and week boundaries use Asia/Jakarta. H-9 defaults to requested deadline, H-7 Live Report to coverage date, H-2 to the original upload plan; production target uses remaining working days when queueing. Weekdays default Monday–Friday, holidays are configurable and Saturday service hours are separate. H-2 allows the cutoff date through its end. The day basis controls are evaluated server-side. H+2 is a read-time triage warning and is evaluated when queueing; no background messenger/escalation worker exists.

Weekly Content quota counts distinct first submissions, excludes cancelled requests and serializes transactions by department/week with PostgreSQL advisory locks. New submissions capture immutable department ID; older records without it conservatively use existing profile department for quota accounting. That legacy ambiguity must be reviewed before enabling quota enforcement. Clarification does not create a second quota entry; changing Non-Content to Content is evaluated against the original first-submit week.

Superadmin exceptions are limited to one request version, one rule and one operation, with reason, 24-hour expiry and one-use consumption. They cannot override ownership, current version, role, asset or status gates. Submitted request detail exposes queue/revision grants. There is no cross-user private-draft exception request inbox: a requester whose private draft is blocked must resolve its inputs or use an approved policy change; superadmin cannot inspect another user's draft to issue a grant. Low-level superadmin exceptions on an authorized own request remain supported.

Unsubmitted owner drafts can be soft-deleted. Their unreferenced private files create durable cleanup jobs. The server checks history references, deletion state and request-prefixed object paths, fails closed if reference checks fail, and offers superadmin retry. Submitted/history objects are retained. Real PDF upload parses the document on the server, rejects invalid/encrypted PDFs and caps pages at 1000; mapping rejects missing/out-of-range page numbers. External Drive links remain explicitly unverified.

Template controls support versioned section ordering and additional required fields, preserving old configs and format flags. Six existing scalar extension types remain available. Richtext, asset and multi-select extension definitions and a general conditional-rule builder are deferred; no inactive controls advertise them.

## Historical workbook dry-run

`/admin/import` and `/api/import/dry-run` require active superadmin; POST checks same origin. CLI example (original stays private):

```powershell
npx tsx scripts/workbook-dry-run.ts 'Content Matrix Genbi 25.26 - Main Dashboard.xlsx' .local/content-matrix-dry-run.json
```

The actual supplied workbook produced **68 Content + 16 Non-Content = 84 candidates**, excluding two examples. These are neither validated unique requests nor imported rows. All five source format/status validation groups resolved, including the special Upload Only status. Private identity/contact validation lists are excluded from reports. Raw titles are hashed for duplicate candidates; contacts, names and external targets are not returned in the report.

The parser enforces 10 MiB input, 256 ZIP entries, 64 MiB total declared expansion, 12 MiB per XML entry, 20 sheets, 10,000 rows/sheet and 50,000 shared strings. It rejects path traversal, VBA, DTD/entity declarations; formulas are never executed and hyperlinks are never fetched. It validates known title headers at the five original blocks, reads cached cells, validates inline format/status choices, records workbook 1900/1904 date system, preserves raw date/precision and flags unknown identity/acceptance, duplicates, missing/multiple dates and unsafe external schemes.

Conservative limitations: serial date cell styles/year reconciliation and localized multi-date interpretation remain review-required, not normalized timestamps. Header validation is tied to the documented workbook shape; future layout changes require parser review. No approved import/staging application, auth creation, acceptance synthesis or KPI backfill exists. Repeated source hash/sheet/block/row keys are deterministic report provenance, not a claim of idempotent live import. `Done` never creates owner approval; `Upload Only` never bypasses review.

## Migrations and evidence

Twelve additive migrations `202612090010`–`202612090021` follow the original nine. They cover formats/catalog/policies, management/query scopes, draft/PDF safety, policy guards, canonical labels/privacy, template controls, exception grants, triage, department snapshot, reporting, calendar filters and day-basis correction. Generated TypeScript comes from the actual local schema.

`tests/eskalasi.test.ts` covers new domain/security cases; `tests/workbook.test.ts` covers synthetic workbook and hostile XML/ZIP cases; `tests/e2e/eskalasi.spec.ts` exercises persisted format/proker, real seven-page PDF bounds, publisher UI, calendar/filter and five viewport checks. `scripts/verify-quota-race.ts` applies all migrations to a uniquely named disposable database inside local Supabase, runs two overlapping transactions for one quota slot, asserts one commit/one policy rejection, then drops only that disposable database. It never resets the app database.

See `UAT.md`, `DESIGN_QA.md` and the appended v0.3 section of `PROJECT_STATUS.md` for measured checks and remaining acceptance work. Production hosting, SMTP, official roster/policy confirmation, Drive provider automation, backup restore/load tests and human UAT remain external rollout work. P1 annotation and Sheets reporting remain deferred.
