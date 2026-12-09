# UAT evidence — local environment

Run on 8 December 2026, Windows / Node 22.14 / Docker Supabase PostgreSQL 17 / Chromium 159 via Playwright. Synthetic data only. No production access, real Google Drive permission test or public deployment. Automated verification is not a substitute for pilot signoff by GenBI members.

Evidence: `tests/domain.test.ts`, `tests/database.test.ts`, `tests/security.test.ts`, `tests/drive.test.ts`, `supabase/tests/001_policies.test.sql`, `tests/e2e/*.spec.ts`, actual screenshots in `docs/screenshots/`. Browser tests run against real local Auth/PostgreSQL/private Storage and the production Next.js build. Isolated PostgreSQL tests use PGlite with test-only Supabase schema shims.

| ID | Expected | Actual / evidence | Status |
|---|---|---|---|
| UAT-01 | Invitation/verified active profile only | Local Mailpit invitation delivered; activated in independent browser context; password set. Public signup and inactive RPC denied | PASS local |
| UAT-02 | Other requester cannot open request/files | Other-owner RPC/read and private Storage signing rejected; user admin URL shows unavailable | PASS |
| UAT-03 | Draft persists, submit once | Seven-unit browser save/reload/submit; duplicate submit/stale edit denied by PostgreSQL | PASS |
| UAT-04 | Clarify/resubmit preserves earlier brief | DB test edits unsent title, DCM still sees submitted snapshot; resubmit retains request code | PASS database; human pilot pending |
| UAT-05 | One active PIC, optional contributors, immutable original deadline | Queue/reassignment database and browser actions; original deadline survives transfer/change | PASS |
| UAT-06 | Assigned production only, PIC publishes | Contributor starts but publication denied; incomplete mapping rejected | PASS database |
| UAT-07 | Published version preview/revision, internal isolation | Real reference upload and authorized PNG retrieval; owner sees review tabs, internal notes denied by RLS; formal revision tested in DB | PASS local |
| UAT-08 | Old version acceptance rejected | V1 revision, V2 publication, V1 stale accept rejected, V2 accepted | PASS database |
| UAT-09 | One decision under concurrency | Two simultaneous Supabase HTTP decisions: exactly one succeeds, one decision row | PASS live local |
| UAT-10 | Manual integration honest; bad URLs fail | Manual provider never reports API verification; external URL/magic-byte validation unit tests; approval independent from pending archive | PASS manual |
| UAT-11 | Exact final archive, no duplicate job | Browser records manual final link confirmation; accepted version outbox has one unique job. Live Google file/access verification not performed | PASS manual; API BLOCKED |
| UAT-12 | KPI snapshots, periods, transfers, no double count | Deterministic DB fixture tests transferred PIC, revised deadline vs baseline, late acceptance, overlapping contributors and exclusive end boundary; named KPI/CSV admin page smoke | PASS database/local UI |
| UAT-13 | Immutable template/history, inactive, last admin | Published v1 preserved after new draft; inactive identity loses DB access; simultaneous superadmin demotions leave one active | PASS live local + database |
| UAT-14 | Responsive, accessible navigation/form/review | No page overflow at 360/390/768/1440 for three roles; form/review at 360; real screenshots. Native dialogs, labelled fields and focus styles implemented. Full assistive-technology and keyboard-only manual audit not performed | PARTIAL |
| UAT-15 | P1 anchored annotations | Deferred; no inactive annotation controls | NOT STARTED P1 |
| UAT-16 | Direct mutation/escalation/export isolation | No table mutation grants; pgTAP verifies RLS/grants/private bucket/fixed search paths; anonymous commands/signup denied; app verifies active profile | PASS tested cases |
| UAT-17 | Source choices exactly preserved | Five DOCX content controls inspected; source dropdown assertions; explicit false Ads accepted | PASS |
| UAT-18 | Seven units, rich copy, refs, reorder/duplicate persist | Browser duplicates/reorders/removes back to seven, uploads private PNG, saves/reloads/submits; JSON roundtrip preserves emphasis/list/Unicode, two labelled refs on selected slides | PASS |
| UAT-19 | Physical/Others/Non-Content/Reels rules | Physical dimensions/orientation, Others description, non-copywriting notes, Reels grouped single deliverable checked in domain/SQL; source v1 caption hidden | PASS database/unit |
| UAT-20 | Publication distinct from design deadlines; WIB UTC | Date conversion, initial future/order validation, unchanged elapsed resubmit and original agreed baseline tested; browser queue retains timestamp precision | PASS |
| UAT-21 | Submitted brief/config immutable | Unsent edits hidden, resubmit snapshots, frozen post-queue, template v1 immutable; extension schema validated by DB | PASS database |
| UAT-22 | All seven outputs required; decisions per version | Six-of-seven fails in DB; seven mapped outputs published through UI; output-specific browser feedback; owner whole-version confirmation | PASS |
| UAT-23 | Safe rich text, reference isolation, stable UUIDs | javascript/data/file/credential URLs and unknown rich nodes denied; DB cross-request FK/asset checks; duplicate references receive new IDs; private upload/preview exercised | PASS tested cases; full fuzz audit pending |

## Actual check results

- `npm run typecheck`: exit 0.
- `npm run lint`: exit 0.
- `npm test`: 20 passed, 0 failed, 0 skipped (includes 12 database subtests plus container test).
- `npm run test:db` / `npx supabase test db`: 13 pgTAP assertions passed on local PostgreSQL.
- `npm run build`: successful optimized Next.js build.
- `npm run test:e2e`: 8 passed in the verified full run (32.0 seconds); any later verification is recorded in PROJECT_STATUS.md.

Earlier failures were repaired: TypeScript package peer compatibility, SQL CASE parentheses and JSON operator precedence, CLI 3 email-login configuration, timestamp precision when assigning unchanged deadline, Next-normalized origin vs incoming Host for uploads, browser selection before editor hydration, and ambiguous test locators. Earlier red test runs are not counted as passes. Screenshots of loading fallbacks were replaced after waiting for actual content.

## Remaining acceptance work

Run human pilot with current approved policies/roster, full keyboard and screen-reader checks, color-contrast audit, large-data/load tests, clean-machine setup/restore drill, production SMTP and Google permission/quotas/provider retry tests. Advanced queue filters and richer template conditional editor are not implemented. P1 annotations/Sheets/import remain deferred. These gaps prevent a blanket production-readiness assertion.

## v0.3 automated acceptance — 9 December 2026

This updates the earlier feature gaps without removing prior results. Human acceptance is still pending. The final upgrade checks include 32 domain/database/parser tests, 13 real pgTAP assertions and 10 production-build browser/API tests; strict typecheck/lint/build passed. See PROJECT_STATUS.md for baseline differences and repaired failed runs.

| ID | Actual evidence | Status |
|---|---|---|
| UAT-24 | Populated initial-upgrade hashes preserved original immutable facts; all original lifecycle/security tests remain. New versioned config and nullable metadata avoid rewriting old snapshots. | PASS tested local upgrade/regression |
| UAT-25 | 13 exact formats, one-output Single Feed rejection, incompatible department proker denial, server label snapshots; browser save/reload preserves proker/format, old editor workflow remains. | PASS tested formats; complete matrix human review pending |
| UAT-26 | H-9/H-7 equality vs one-day-short checks; working-day weekend test; WARN permits eighth slide; immutable ENFORCE requires explicit confirmation; one-use exception/audit and private-draft denial; two actual overlapping quota transactions yield one committed request. Read-time H+2 implemented. | PARTIAL: complete midnight/holiday/H-2/H+2 boundary matrix and first-response SLA remain |
| UAT-27 | Design/copy/both mandatory for new formal decisions; stale decision rejected; both contributes once/category. Existing revision/approval races retained. Eight-slide WARN is recorded and permits submit. | PASS tested cases; historical unknown classification intentionally unresolved |
| UAT-28 | Liaison/publisher assignment distinct from production; coordinator cannot publish artwork; assigned publisher cannot approve; accepted PIC/KPI unchanged, peer named publication metric hidden. | PASS tested authorization; official liaison roster pending |
| UAT-29 | Owner-scoped calendar excludes other-owner requests; planned/actual/design dates distinguished; wrong accepted version/nonpublisher publication denied; real browser publication and calendar/program filter. | PASS tested cases; no external social verification |
| UAT-30 | Actual workbook dry-run returns 68+16 candidates, excludes two examples; safe dropdown validation metadata and raw date/status provenance; hostile ZIP/XML denied, formula never executed; no operational writes. | PARTIAL: serial style/year/multi-date normalization and approved staging/import deferred |
| UAT-31 | Actual before/after login, three roles, editor/review, settings/KPI/calendar images; 360/390/768/1280/1440 checks, drawer Escape/focus restoration, no page overflow and computed reduced-blur fallback. | PARTIAL: WebKit unavailable, physical-device/screen-reader/full accessibility audit pending |
| UAT-32 | Combined server filters/counts/pagination; grouped summary uses same full authorized filtered set; admin overview passes current filters to CSV, formula sanitization retained. Negative owner/role filters tested. | PASS tested cases; large-data benchmark pending |
| UAT-33 | All original auth/invite, owner/asset/RLS/Storage, version race, seven-output approval/manual archive tests pass; new real seven-page PDF allows valid mapping and rejects page eight. | PASS local manual mode; production/provider checks blocked on setup |

Draft deletion and durable cleanup are implemented with owner-only command and fail-closed reference checks; automatic DB deletion/privacy cases pass. Storage outage/retry and comprehensive orphan recovery fault injection remain operational acceptance work. Section order/additional required fields are implemented; richer extensions/general conditional-rule editor are not advertised as complete.
