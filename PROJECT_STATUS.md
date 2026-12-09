# GRAFIS implementation status

Updated 8 December 2026 (Asia/Jakarta). Baseline PRD/SPEC/PROMPT v0.2 retained unchanged. Source DOCX retained privately, excluded by .gitignore. The initial workspace had documents only and no Git repository; Next.js also generated AGENTS.md with framework-specific instructions.

## Release assessment

A functional local application and the central P0 request-to-approval flow are implemented and verified against real local Supabase Auth/PostgreSQL/Storage. This is not a claim that every P0 acceptance detail or production rollout is complete. Pending advanced filters, template policy controls, manual accessibility review and provider verification are listed below. No production credentials, official roster, brand pack or hosting account were supplied.

## Executed plan

1. Foundation: Next.js App Router, strict TypeScript, Supabase SSR/Proxy sessions, relational migrations, RLS/grants, transactional commands, private Storage and reproducible individual accounts.
2. Source intake: four source sections, exact dropdown controls, ordered UUID unit builder, structured rich text, multiple per-unit/global references, caption/guidelines, separate UTC/WIB schedules, atomic draft/save/submit, immutable submitted snapshots, derived expected outputs.
3. Production/review: clarification, assignment/contributors, deadline history/baseline, production start, complete review mappings, immutable published versions, output comments/internal notes, current owner whole-version decisions, notifications, manual archive state/outbox.
4. Management: workload, individual/superadmin KPI, users/invitations, departments, versioned constrained template drafts/preview/publish/activate, settings, audit and CSV.
5. Verification/handoff: lint/typecheck/build, isolated PostgreSQL/domain tests, real Supabase pgTAP, Chromium workflows, actual mobile/desktop screenshots and setup/UAT docs.

## Feature matrix

| Area | Priority | Implementation / verification |
|---|---|---|
| Invite-only active verified identity, 3 roles | P0 | IMPLEMENTED / VERIFIED: local email capture, invitation activation, password setup, all 3 role logins, disabled identity denied |
| RLS, scoped API, protected mutations, private files | P0 | IMPLEMENTED / VERIFIED cases: other-owner and anonymous denial, direct role/status writes denied, internal/private asset isolation, server-only byte finalization |
| Last active superadmin | P0 | IMPLEMENTED / VERIFIED: advisory transaction lock; simultaneous demotions leave exactly one |
| Source-aligned form, rich units, multiple refs, physical/Reels rules | P0 | IMPLEMENTED / VERIFIED: source dropdowns, Unicode/format roundtrip, browser duplicate/reorder/save/reload, real reference PNG upload/authorized retrieval |
| Snapshot/template history and scope freeze | P0 | IMPLEMENTED / VERIFIED: unsent clarification edits hidden, stable request code, post-queue edits rejected, immutable v1/review/history |
| Lifecycle, assignment, deadline baselines | P0 | IMPLEMENTED / VERIFIED through DB and browser commands; only PIC/superadmin publish or change production team |
| Grouped versions, full output coverage, review and approval | P0 | IMPLEMENTED / VERIFIED: missing 1/7 rejected; full 7 output UI publication, output feedback, V1 stale decision rejection, V2 acceptance; live concurrent decisions yield one outcome |
| Image/PDF/Drive previews | P0 | IMPLEMENTED: image URL/private preview and PDF download, explicit 1-based PDF mapping. Real reference PNG verified; PDF page count is not parsed or certified |
| Manual Drive and durable final archive job | P0 | IMPLEMENTED / VERIFIED local manual workflow. Pending archive remains after approval; manual confirmation explicitly labelled; unique accepted-version job. Synthetic links are not real Drive files |
| Automated Drive provider/worker | Credential dependent P0 | BLOCKED / NOT IMPLEMENTED beyond adapter contract and durable outbox. No organization credential/root/access policy; no live Google checks, retries, quota test or automatic archival |
| Workload and KPI snapshots | P0 | IMPLEMENTED / VERIFIED: own vs superadmin named access, transfer/baseline/late acceptance/overlap/period boundary fixture; no arbitrary score or slide-as-request inflation |
| Superadmin user/department/template/settings/audit, CSV | P0 | IMPLEMENTED; page/data/CSV smoke verified. Template extensions are six safe scalar types, max 12; general rule editor and richer extension types outstanding |
| Search/status/deadline sort/pagination | P0 | IMPLEMENTED / VERIFIED: server pagination 15 rows with scoped aggregate counts; per-ID details avoid list cap; reporting/workload readers retrieve API batches |
| Advanced queue filters | P0 | NOT IMPLEMENTED: department/type/channel/Jenis/PIC/date-range controls; current UI provides keyword, status and deadline sort |
| Responsive UI / accessibility | P0 | VERIFIED automatic page-overflow tests at 360/390/768/1440 and form/review at 360; actual screenshots inspected. Full keyboard-only/screen-reader/contrast audit and real-device pilot pending |
| Annotation / Sheets / legacy import | P1 | NOT STARTED, hidden from navigation. Requires complete P0 signoff and actual source/credentials; no claimed migration |
| Deployment, production SMTP, backup/restore drill | External operations | NOT PERFORMED. Setup/production bootstrap documented; local email delivery verified only |

## Measured checks

| Command | Actual result |
|---|---|
| npm ci / npm installs | Lockfile and compatible installed dependencies; npm audit during install reported 0 vulnerabilities |
| npm run typecheck | PASS, exit 0 |
| npm run lint | PASS, exit 0 |
| npm test | PASS: 20 tests including 12 PostgreSQL subtests; no failures/skips. Explicit cross-request reference insertion rejected |
| npm run test:db (Supabase CLI) | PASS: 13 pgTAP assertions on real local PostgreSQL |
| npm run build | PASS: Next.js 16.5.1 optimized build, strict TypeScript and all routes emitted |
| npm run test:e2e | PASS: 8 Playwright browser/API tests against production local server and real Auth/DB/Storage; includes local invitation, admin pages/CSV, two races, template/inactive policy, complete workflow and responsive screenshots |
| npx supabase gen types typescript --local | PASS: lib/database.types.ts generated from running schema |
| Migrations | Nine migrations applied locally; all nine also create clean schema and execute domain tests under isolated PostgreSQL |

The Playwright-owned preview server is stopped by its runner after checks. Docker/Supabase services remain available. Run npm run dev to open the application. Local account credentials are in ignored .local/accounts.json and are not committed to source/docs. Two superadmins, 18 DCM and three requesters were seeded; browser invitation tests can add synthetic users and workflow tests add synthetic requests.

## Failures encountered and repaired

- docker info initially failed (daemon absent / sandbox pipe denied); Docker Desktop started hidden via native escalation, real local services subsequently started.
- npm registry fetch initially failed EACCES in sandbox; native approval escalation allowed installation. TypeScript latest 7 conflicted with Next lint peer range; compatible TypeScript 6.0.3 selected. ESLint 9 remains compatible with installed Next config, despite npm deprecation notice.
- Supabase CLI not globally installed; project dev dependency 3.5.0 used. CLI 3 renamed inbucket to local_smtp, and auth.email.enabled controls email login separately from global signup. Initial Email logins are disabled failure was corrected while signup remains off.
- First migration startup found CASE parentheses and JSON operator precedence errors; fixed, migrations reapplied and tested.
- Sandbox tsx hit OS userInfo ENOMEM permission-related failure; tests run successfully through native escalation.
- Browser tests exposed unchanged deadline seconds lost by datetime-local display and incoming Host differing from Next internal URL; fixed without bypassing deadline rules or origin checks.
- Browser test selectors matched multiple statuses/manual archive messages and native file selection ran before editor hydration. Locators/readiness checks fixed. Early loading screenshots replaced with content screenshots; failed runs are not counted as passes.

## Design and explicit deviations

Provisional navy/blue tokens, local Inter font, Lucide icons and a typographic mark; no official logos fabricated. Native labelled controls/details/dialogs keep dependencies limited. Rich text uses allowlisted Tiptap document nodes and safe JSX rendering; no raw HTML renderer. The modular monolith uses aggregate draft JSON for validated transport/reconstruction plus normalized content_units, brief_references, extension values and relational output mappings; immutable snapshots retain the exact template config.

PGlite is a test engine with auth/storage shims only. Production and local app runtime always require Supabase; no localStorage source of truth or fake auth fallback. Source brief dropdowns were extracted directly from Word controls without reproducing personal content. Only Feeds is source-evidenced; other modes and policies remain proposed configurable defaults.

Remaining P0 scope/limits: advanced queue filters; full field-order/general conditional-rule editor (physical source rules fixed; upload/caption policies configurable); richtext/asset/multi-select extension field types; draft deletion UI; verified PDF page counts; provider automation. CSV currently exports the complete authorized submitted request set in UTC, rather than an interactive KPI-period export. No exceptional administrative approval override is implemented: owner acceptance is never bypassed. Annotation/Sheets/legacy import are deliberately deferred. Detailed request history is not paginated for very large per-request threads; load testing and orphan staged-asset cleanup remain operational work.

## External inputs and next actions

Provide approved roster/departments and organization-period policy, current form/template policy confirmation, official brand assets, authorized Drive ownership/root/permission policy and Google credential, separate production Supabase/SMTP/hosting. Other Forms/Sheets sources remain absent. Before rollout: finish remaining P0 controls, run human UAT and accessibility audit, configure/test staging SMTP/Drive, test backup restore/load, and deploy to a supported Node host. Do not reuse demo accounts or passwords in production.
## 9 December 2026 login repair
Docker/Supabase were unavailable and were restarted. Local Auth minimum password length adjusted to 8 to support explicitly requested test credentials. Three demo passwords reset and verified via Supabase password login; ignored .local/accounts.json updated. Existing GRAFIS server on 127.0.0.1:3000 retained. Public hosting is not configured.

## v0.3 Eskalasi upgrade — current execution

Plan: (A) capture baseline and incrementally apply DESIGN.md using exact supplied assets; (B) additive format/proker/filter, operational responsibility, versioned warning policies, publication/calendar/reporting and remaining P0 safety; (C) regressions, visual inspection and documentation, then workbook dry-run only after core gates. Preserve existing local accounts, passwords, submitted snapshots and source setup/status history. No DB reset, fabricated acceptance or production integration.

Git target requested: https://github.com/Asricky/Grafis.git, author asricky. Current folder initially has no .git. Private workbook, DOCX, zip, local env/accounts and screenshots are excluded before repository preparation. Baseline results from this execution will be recorded separately from prior runs.

## v0.3 Eskalasi — implemented local evidence, 9 December 2026

This section supersedes earlier outstanding-feature rows where implementation is now recorded, while preserving the original v0.2 execution history. The original nine migrations remain intact. Twelve additive migrations `202612090010`–`202612090021` were applied to the populated local Supabase without reset, reseed or password changes. The same migrations build clean disposable schemas in tests. Before/after integrity hashes verified unchanged original request/submitted brief, original deadline, accepted-version/time, brief revision, review, formal decision and acceptance-member facts across the initial populated additive upgrade. Subsequent E2E runs add explicitly synthetic fixtures; the original whole-database hash comparison is not presented as a hash of the later test-expanded database. Private pre-upgrade dump/integrity evidence remains under ignored `.local/`.

### Implemented and verified

- DESIGN.md tokens, unchanged supplied logo/mascot, floating glass shell, solid content/edit/review surfaces, mobile bottom navigation/drawer, focus/skip link and reduced transparency/motion/forced-colors fallback. Real before/after images at five viewport widths; see `docs/DESIGN_QA.md`.
- Exact 13 historical format labels with stable codes and new versioned template; compatible Jenis/Request/channel/unit strategies, Single Feed one output, optional external HTTPS brief and coverage date, department Program Kerja catalog and immutable submitted labels. No official roster/programs inferred from workbook.
- Advanced server filters, scoped aggregates, 15-row pagination, grouped request summary by kind/format/department/program/WIB month and superadmin filtered CSV. Operational coordinator/publisher workload and manual publication counts remain separate from design KPI and acceptance snapshots.
- Separate active PJ Content/PJ Sosmed assignments and handoff history; configured department liaison on new submissions. Existing production PIC, contributor and owner approval gates retained. No extra account role.
- Immutable policy versions and first-submission snapshot, WARN/OFF defaults, explicit confirmation gate for ENFORCE, server preview/evaluation, WIB/business-day handling, revision design/copy/both counters with legacy unknowns and rule-specific audited one-use/24-hour superadmin exceptions. Weekly department quota has a live overlapping-transaction test in an isolated database. New first submissions snapshot department ID.
- Manual publication requires owner-approved current accepted version and assigned publisher/superadmin; HTTPS actual posting record, correction history, reasoned rescheduling and separate planned/design/actual calendar. Program filter and requester-own scope retained. Non-content defaults to N/A; no fake social or Google API verification.
- Owner-only unsubmitted draft deletion, durable safe file cleanup/retry; reference-check failures fail closed. Real server PDF parsing/page count and out-of-range mapping rejection. Constrained template section order and additional-required-field controls preserve older immutable configs.
- Superadmin workbook dry-run API/UI and bounded parser. Actual private source: 68 Content, 16 Non-Content, two examples excluded, 84 candidates. Five format/status validation groups resolved; raw dates/statuses and deterministic provenance retained. No live import, auth, approval or KPI rows created from workbook.

### Measured checks in this upgrade

| Check | Actual evidence |
|---|---|
| Baseline | Typecheck/lint, 20 tests and 13 pgTAP passed. Baseline browser 7 passed/1 failed due ambiguous `role=status` matching Next dev indicator; repaired with exact visible success text. First build finished after initial CSS changes, not an untouched baseline build. |
| `npm run typecheck` | PASS exit 0; production build also checks strict TypeScript. |
| `npm run lint` | PASS exit 0. |
| `npm test` | PASS 32 tests, 0 failed/skipped; includes original 12 DB cases plus eight Eskalasi DB cases and three parser cases. |
| `npm run test:db` | PASS 13 pgTAP assertions on real local PostgreSQL with the final schema. |
| `npm run build` | PASS optimized Next.js 16.5.1 build, original/new authenticated routes and APIs emitted. |
| `npm run test:e2e` | PASS 10 browser/API tests on production local build; original eight retained and two v0.3 cases added. Local invitation redirect requires server 3000 in addition to isolated preview 3100. |
| `npx tsx scripts/verify-quota-race.ts` | PASS two real overlapping PostgreSQL transactions for one weekly slot: one commit, one policy rejection; isolated test database removed afterward. |
| Supabase generated types | Generated from running local schema after new RPCs/tables; no placeholder database types. |
| Real workbook dry-run | 84 candidates (68+16), two examples excluded, five safe validation groups resolved; report private `.local/content-matrix-dry-run.json`. |
| Visual evidence | Real login/role/editor/review/calendar/admin captures at 360/390/768/1280/1440; native images inspected. No page overflow in tested routes. WebKit unavailable. |

Failures were corrected, not counted as passes: ambiguous PL/pgSQL `operation` in exception lookup; test combobox label lookup; production CSS minification dropping standard reduced-blur declaration; missing notes in a synthetic eighth-slide fixture; strict TypeScript annotation in quota test script. A later invitation run failed because the configured port-3000 redirect server had exited, while 3100/API stayed healthy; starting the actual app server restored the complete 10-test pass. Inspection also corrected request section-link spacing and calendar agenda ordering.

### Remaining limits and rollout inputs

No public deployment, production SMTP/Drive provider automation, official roster/period/alias import, restore drill, load test or human cabinet UAT. Local server and real Supabase are required; no fake auth/database fallback. Historical policies still require current-cabinet confirmation. Older quota rows without department ID snapshots fall back to existing profile department, so review that ambiguity before enforcement. H+2 read-time triage age is present; a full first-substantive-response SLA metric/deduplicated routing worker is not implemented. Private-draft exception request inbox is not implemented; other-user drafts remain private. General template condition builder and richtext/asset/multi-select extension types remain deferred (six safe scalar types work). Workbook serial-date style/year and localized multiple-date reconciliation require manual review; approved staging/import application, annotations and Sheets reporting remain P1, unimplemented.

Full screen-reader, physical-device, Safari/WebKit and accessibility certification are outstanding. The token contrast/control checks and keyboard/drawer tests are targeted evidence, not blanket compliance. See `docs/CONTENT_MATRIX_IMPLEMENTATION.md`, `docs/DESIGN_QA.md` and appended UAT-24–33 for detailed limits.

Git was initialized on `main`, origin is `https://github.com/Asricky/Grafis.git`, local author `asricky`; GitHub credential identity verified as Asricky. Original workbook/brief/zip, env/accounts, dumps and screenshot evidence are ignored. A local source commit is prepared after verification; no remote push or public website deployment is claimed. The Git credential should be rotated following the token exposure reported during this session; no token was saved to source/docs.
