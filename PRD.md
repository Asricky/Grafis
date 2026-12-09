# GRAFIS — Product Requirements Document

**GenBI Request and Flow Information System**  
*From Request to Creation.*

| Document control | Detail |
|---|---|
| Version | 0.3 — Eskalasi / Content Matrix alignment |
| Date | 9 December 2026 |
| Product | Internal responsive web application, GenBI Telkom University |
| Product owner | Super admin / representative of DCM (to be confirmed) |
| Target | Requesters from other departments; 18 DCM admins; 2 super admins |
| Language | Indonesian UI, familiar terms such as brief, deadline, PIC, review |
| Status | Incremental upgrade of working local application; historical Content Matrix rules require current-cabinet confirmation |

## 0. Source and change control

**Source:** `Brief GenbitizenStory May.docx`, Content Request Form ARCADIA (7 rendered pages). Page 1 contains Informasi Konten and Detail Konten; pages 2–7 contain seven ordered content slides with copywriting and notes/references; page 7 contains Caption. The original Word content controls also reveal complete dropdown option lists, not just the selected values visible on page 1. The sample is historical (27 May 2025, 16:00 WIB); it is not a live request or a fixed default.

**Confirmed from the document:** field labels, selectable values, per-slide copy and notes, multiple hyperlinks and embedded visual examples, physical size/orientation instruction, and caption including hashtags. **Proposed GRAFIS additions:** account/department autofill, requested and agreed design deadlines, global design guidelines, configurable conditional fields, repeatable scenes/items for non-Feeds formats, asset versioning and workflow. Only one Word brief was supplied; Content Matrix adds format choices and historical operating rules, but not detailed briefs for every type. Do not turn assumptions into official policy. Source spelling `Potrait` is mapped to the corrected display label `Portrait`; original label remains documented in `SPEC.md`.

Keep the existing three-role workflow, privacy, KPI and storage architecture from v0.1. v0.2 established intake/review; v0.3 extends the working implementation without a rewrite. `PRD.md` defines product behavior, `SPEC.md` defines implementation contracts, and `PROMPT.md` drives execution. No need to wait for the original DOCX to implement this mapping. Do not embed real sample identities, personal contact information, source Drive URLs, photos or legacy cabinet logos in demo seeds or public repositories.

## 0A. v0.3 requirements — normative additions and precedence

**Inputs:** `Content Matrix Genbi 25.26 - Main Dashboard.xlsx`, `PROJECT_STATUS.md` (8 December baseline + 9 December login repair), approved user-selected Eskalasi mascot and supplied cabinet logo. `DESIGN.md` is the mandatory visual contract; `docs/CONTENT_MATRIX_MAPPING.md` records evidence, mapping, ambiguities and import gates. v0.3 sections supersede any older references to generic visual tokens, no lead-time policy, no calendar/publication tracking, source/Sheets not supplied, and starting from an empty repository. Keep all other v0.2 security, review, rich brief, lifecycle, KPI, and acceptance contracts. Status reports are evidence of prior local implementation, not independent verification of this upgrade.

### 0A.1 Upgrade priorities and invariants

- **P0 existing completion:** preserve real local Supabase/Next.js App Router and all working flows. Finish advanced server-side queue filters (department/type/channel/Jenis/PIC/date ranges plus new format/proker), draft deletion with safe asset cleanup semantics, constrained template field order/conditional controls and safe extension fields, truthful PDF page verification, accessibility and tests. Automated Drive is credential-gated; manual restricted links remain functional. Do not reset database, seed over existing users, change passwords or replace auth. Preserve 18 DCM + 2 super admin planning counts, not hard limits.
- **P0 v0.3:** cohesive Liquid Glass restyle; source-aligned additional format options, proker catalog, versioned policy warnings/config, operational responsibility and department liaison, calendar and manual publication tracking, scoped request/workload reporting. Introduce schema via additive/backward-compatible migrations and feature flags/nullable fields where needed. Request approval remains owner-only, version-specific; existing rows and snapshots stay valid. Do not make unconfirmed historical policies block production by default.
- **P1:** import dry-run and approved historical staging, optional Sheets reporting, reminders, image annotations (after core regression passes). Excel is the reference source, not runtime DB. No automatic posting, broad WhatsApp integration or ingestion of source contacts. Production import and policy enforcement require explicit approval.
- Implementation may be phased, but working vertical slices and regression evidence are required; no empty navigation or fake connected states. No new role or alternate DB.

### 0A.2 Content Matrix field and format changes

Keep four DOCX-derived brief sections and original Request/Channel/Jenis keys. Add optional `Program Kerja` selected from active, scoped department catalog (allow explicit “Tanpa proker” for ad hoc request; configurable requirement); optional global `Link Brief Eksternal` (labelled HTTPS link, never substitute structured brief); **Format** as a separate stable template field, filtered by Jenis and compatible Request/Channel. Source matrix CONTENT options: `[IG] Reels`, `[IG] Story`, `[IG] Feed - Carousel`, `[IG] Single Feed`, `Tiktok`, `Live Report`. NON CONTENT options: `Template Live Report`, `VBG`, `Banner`, `Sertifikat`, `Video Vertikal`, `Poster`, `Etc (Detailin di Content Brief)`. See mapping doc for exact dropdown evidence and source aliases. Retain old options; add a new template version, not destructive mutation. New TikTok channel and Live Report request type may be proposed in template v2; do not confuse format with Ads or Jenis. Digital banner/Poster need not be physical; apply physical dimensions only when physical is selected. Single Feed defaults to one output; Carousel uses slide builder; video/Live Report modes proposed and must be explicit about expected output (live-report plan/assets, not a promise to publish). Existing request types and mappings must not change retrospectively. New format optional for migrated drafts or clearly validated under new active template. `Tanggal Pengajuan` = actual first in-app submit event (not editable). `Tanggal Posting / Print` = planned date/time with explicit publication vs print context. Design deadline stays separate. Date-only legacy values stay date-only. `Link Postingan` = actual external URL recorded only after manual publication. `phone number` is private coordination info only if explicitly authorized, not a new required field or visible dashboard column. No WhatsApp messages sent automatically.

### 0A.3 Operational policy (historical source, proposed warning defaults)

Matrix Dashboard B6 and B22:E29 specify H-9 request, H-7 Live Report notice, 7 working days production, max 7 Feed slides incl cover, max 2 design revisions and max 2 copywriting/information revisions, last revision H-2 upload, no-response escalation H+2, max 4 contents/week, weekdays 08:00–20:00 and Saturday 08:00–15:00 despite workdays stated Mon–Fri. Settings → Kebijakan Request: immutable published version, per-rule OFF/WARN/ENFORCE, preview on synthetic cases, audit and current-cabinet activation. Initial historical policy is WARN (or OFF for ambiguous scope), never hard reject until super admin confirms. Make threshold, time basis (calendar vs working days), reference anchor (design deadline vs planned publication), week definition/quota scope and holidays/working hours configurable. Proposed default: H-9 calendar days before requested design deadline (source says before deadline, meaning unconfirmed), H-7 calendar days before Live Report event/planned coverage, H-2 calendar days before planned upload, H+2 calendar days after first submit without substantive triage; 7 Mon–Fri working days from accepted/queued brief, holidays configurable, Saturday service only by default. Use Asia/Jakarta local dates, not UTC calendar days. Weekly cap 4 content requests is informational until scope (department vs organization vs requester) confirmed; proposed display per-department Monday–Sunday; count distinct first-submitted, non-cancelled Content requests, never slides or resubmissions. Warnings show exact reason/next allowable date where computable. If ENFORCE, validate server/transactionally; allow explicit reasoned super admin exceptions only for policy constraints, never authorization/review integrity. Time changes and policy-version selection audited. Existing in-flight work not silently revalidated; snapshot policy at first submit, separately record subsequent exceptions. Confirm exact rules before live activation.

Revision categories: formal decision remains owner-only on current published version, reason required. Add design/copywriting/both category; count one formal decision per category per version, both increments each once. Comments and internal notes do not consume rounds. Show used/remaining, cutoff warning; after limit/cutoff allow approval, discussion or reasoned policy exception, never auto-approval. Copywriting feedback does not rewrite frozen brief; material scope change creates linked new request; no hidden mutation. Existing unclassified rounds remain unknown, not assumed zero. No false refusal based on missing historical classifications. H+2 alert goes to appropriate liaison/super admin; no automated WhatsApp or bypass of chain of command.

### 0A.4 Responsibility model and triage

Keep existing account roles and one production PIC + contributors. Distinguish `PJ Requester` (owner), `PJ Content` (DCM coordinator/brief validator), `PJ Desain` (existing production PIC + contributors), `PJ Sosmed` (publishing assignee). Coordinator and publisher are scoped operational assignments, not new account roles, do not grant production-edit/review-publish/approval powers, and do not automatically earn design KPI credit. Same member can have multiple responsibilities; preserve one current production PIC, independent membership snapshots and audit history. Super admin manages effective-dated department→active DCM liaison defaults; on submit propose/auto-assign coordinator if configured, otherwise unassigned queue. No automatic assignment to historical names; verify roster. Admin triage as currently permitted, request clarification before queue; coordinator recorded for handoff, not a new restrictive gate until policy approved. Only production PIC/superadmin can publish design review and change production team per existing rules. Social responsibility can be assigned/reassigned by permitted DCM/superadmin, audited; only assigned social member/superadmin records publication. Upload Only is a work mode, not a design lifecycle status: optional P1 workflow for existing authorized asset with owner approval and full review mapping, no fabricated design delivery or credit; until implemented, legacy flag only.

### 0A.5 Proker, calendar, publication and reporting

- Super admin manages proker by department and organization period: name, routine/non-routine/ad hoc, active flag, optional event dates and recurrence description. Catalog from historical matrix is reference, not current roster. Historical links/snapshots preserved when renamed or deactivated. No automatic request generation. DCM sees submitted requests in calendar by department/proker and date kind; requester sees own only. Default calendar agenda/month, planned posting/print separate from agreed design deadlines and proker event dates; filters in WIB, show upcoming and overdue. Never infer actual publication from planned time. No calendar sync or drag-reschedule required.
- `publication_status` orthogonal to design status and archive state: NOT_APPLICABLE, UNSCHEDULED, SCHEDULED, PUBLISHED (manual record), optionally SKIPPED with reason. Planned schedule may exist while design pending; mark published only when design COMPLETED and current accepted version exists, with actual timestamp and valid HTTPS posting URL for digital content (print/physical uses fulfillment note optional if separately approved). Non-content default NOT_APPLICABLE; planned print can still appear in calendar. Do not change design acceptance, archive or KPI baselines when recording publication. Reschedule with reason and actor/time, preserve history. Manual link means recorded, not independently verified external post. Undo/correct only audited authorized command, never overwrite design approval. No automatic social publishing. Missing source posting links remain unknown.
- Admin dashboard: request counts by Jenis/format/department/proker/period, queue by PIC and due dates, pending publication. Distinct requests, not slides. User status labels separate for design/archive/publication. Super admin KPI adds coordinator workload/response lag and publisher workload/manual published count as separate operational metrics; keep existing design first-delivery, acceptance and membership snapshots, do not conflate counts. CSV with filters and scope where supported, WIB display; historical rows segregated and excluded from performance KPI until evidence verified. No rank or composite score.

### 0A.6 Acceptance addenda (existing UAT remains)

| ID | New acceptance scenario |
|---|---|
| UAT-24 | Preserve old request/template/review snapshot, original deadline and accepted-version integrity after additive upgrade; existing 7-output regression remains green. |
| UAT-25 | Select Content vs Non-Content formats from new template; correct conditional unit/size/format behavior, ad hoc proker and external reference link; prior drafts remain usable. |
| UAT-26 | H-9/H-7/H-2/H+2, working-day/weekend/quota boundaries in WIB; WARN permits and shows reason; ENFORCE only after explicit activation; authorized exception audited; concurrency quota no race. |
| UAT-27 | 7-slide Feed cap incl cover; 8th warns or blocks per policy, not retroactive; design/copy/both counts, stale/repeated decision rejected, comments do not count. |
| UAT-28 | Liaison, production PIC, contributor and publisher assignment/reassignment distinct; inactive profiles rejected; no role escalation or duplicate design KPI credit. |
| UAT-29 | Calendar/filter scoped by role and proker; agreed deadline vs planned vs actual publication distinct; valid post recording after approval, non-content N/A, no fake external verification. |
| UAT-30 | Legacy dry-run extracts actual headers, ignores placeholders and examples, preserves raw statuses/date-only/multiple dates, flags unknown identity and rejects unsafe URL; no write to live requests/KPI; idempotent approved staging if implemented. |
| UAT-31 | Real screenshots of all 3 roles, mobile 360/390, tablet/desktop, focus/keyboard, contrast, reduced transparency/motion, WebKit if available, no covered content, no fake control. |
| UAT-32 | Existing advanced filters combined with new format/proker/date range: server-side scoped counts/pagination/export; cross-role negative tests. |
| UAT-33 | Existing local login/invite/auth, file permissions, Drive manual status, PDF mapping and version races preserved; live provider tests only with credentials. |

**Signoff:** workbook historical rules, roster, alias mappings, quota scope and policy version require Eskalasi owner confirmation; actual application changes and verification are Codex work, not established by these docs. See `DESIGN.md`, `SPEC.md` v0.3 delta, and mapping for implementation.

## 1. Background and problem

DCM (Design and Content Management) is the intermediary and service team for design requests from other GenBI departments. Requests currently use Google Forms and Google Docs, with tracking in Google Sheets; communication and feedback may occur separately. The proposed product consolidates request intake, assignment, production, review, revision, acceptance, archival and workload reporting. It is not a graphic design editor, automated social-media publishing service or general project management platform. Manual publication tracking and a scoped calendar are now included.

### Goals

- Requesters can submit a structured brief, track their own requests, review the correct version, request changes and confirm final acceptance without repeatedly contacting DCM.
- DCM can manage incoming requests, assign a single PIC plus collaborators, update progress, publish deliverables and handle feedback centrally.
- Super admins can manage accounts, departments, request templates, integration configuration and KPI reporting.
- Retain Google Drive as the organizational archive for design files; provide a private preview where supported, and use Sheets for reporting rather than duplicate manual entry.
- Keep the app lightweight, mobile-friendly, readable and simple to maintain across GenBI organizational periods.

### Proposed success metrics (targets to agree after baseline)

| Metric | Proposed target / measure |
|---|---|
| Adoption | At least 90% of new design requests recorded in GRAFIS during pilot, after onboarding |
| Traceability | 100% of queued requests have PIC, deadline, status and change history |
| Delivery tracking | 100% of completed requests have a version-specific acceptance and archived final link or explicitly flagged archive issue |
| Review | All revisions after pilot rollout recorded against a review version |
| Usability | At least 80% of UAT participants complete their assigned critical task without assistance |
| Responsiveness | Target core-page LCP ≤ 2.5 s on representative devices/network; measure, do not claim before tests |

## 2. Scope and release priorities

**P0 = required for first usable release. P1 = next increment. P2 = future option.**

| Scope | Priority |
|---|---|
| Invite/allowlist login, role and department isolation | P0 |
| Source-aligned content request form, repeatable content builder, rich text, per-unit references, draft, submit, needs-info, list/detail and search | P0 |
| Request queue, PIC and contributors, agreed deadline, state transitions | P0 |
| Asset versions, file preview, Google Drive link, review comments, revision and explicit acceptance | P0 |
| Drive archive: manual restricted link fallback, automated folder/upload via configured organization credential; clearly show integration state | P0 capability; automation requires credentials and live integration verification |
| Status and review timeline; in-app notifications | P0 |
| DCM workload and basic analytics; super admin KPI, CSV export | P0 |
| Super admin accounts, departments, template versions, audit logs | P0 |
| Google Sheets one-way reporting sync and retry; CSV export fallback | P1 (P0 CSV) |
| Image annotation with anchored pins, rectangle or freehand; version-linked and responsive | P1, only after review flow passes |
| Email notifications, due-date reminders, organization-period filtering | P1 |
| Existing workbook import (dry run, mapping and dedup) | P1; sample now provided; approved migration and roster still required |
| PDF annotation, video timestamp review, advanced scoring, external reminder automation | P2; scoped calendar and policy warnings are v0.3 requirements |

Non-goals: public registration, public gallery, AI image generation, billing, complex chat, editable design canvas, real-time presence, microservices, automated social publishing, and a dual-master Sheets/database system.

## 3. Roles and authorization

Each active account has exactly one role. Admin DCM may also submit their own requests as requester; this does not let them impersonate another user. Request ownership and assignment are separate from account role. Counts (18 admins, 2 super admins) are initial planning assumptions, not hard-coded limits.

| Capability | User | Admin DCM | Super admin |
|---|---|---|---|
| Create / read own draft and submit | Yes | Yes | Yes |
| Read other people's submitted request/brief | No | Yes | Yes |
| Read other people's drafts | No | No | No by default |
| Edit own draft / respond to needs info | Yes | Yes | Yes |
| Triage submitted request and allocate / reassign team | No | Yes, auditable | Yes, auditable |
| Update production, upload / publish review version | No | Assigned PIC/contributor; PIC publishes | Yes |
| Comment on published version | Own request only | All submitted requests (shared or internal per permission) | All submitted requests |
| Request revision / accept version | Request owner only | If owner, as requester | If owner only; no exceptional approval override in this release |
| View internal notes | No | Yes | Yes |
| View workload / active tasks across DCM | No | Yes | Yes |
| View own KPI | No | Yes | Yes |
| View named individual KPI across members | No | No | Yes |
| Manage accounts, roles, templates, departments, global config | No | No | Yes |
| Audit logs and full export | No | No | Yes |

Default permissions: a requester sees only their own requests (not every request from their department). A DCM admin can read all submitted request details and workload, but cannot change a colleague's production or publish a version unless assigned and permitted. Triage/reassignment is open to DCM admins and is audited; only a PIC or super admin may change the team of a request already in production. Contributors may work on assigned requests but only the PIC or super admin publishes for review. No anonymous access. Internal notes, private working files, and operational errors are never shown to requesters. Do not trust client-side navigation for security.

## 4. Process and state machine

### 4.1 Request lifecycle

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SUBMITTED: owner submits
    SUBMITTED --> NEEDS_INFO: DCM requests clarification
    NEEDS_INFO --> SUBMITTED: owner updates and resubmits
    SUBMITTED --> QUEUED: PIC and deadline set
    QUEUED --> IN_PROGRESS: assigned team starts
    IN_PROGRESS --> IN_REVIEW: PIC publishes version
    IN_REVIEW --> REVISION_REQUESTED: owner requests revision
    REVISION_REQUESTED --> IN_PROGRESS: assigned team starts revision
    IN_REVIEW --> COMPLETED: owner accepts current version
    SUBMITTED --> CANCELLED: owner or DCM cancels with reason
    NEEDS_INFO --> CANCELLED: owner or DCM cancels with reason
    QUEUED --> CANCELLED: PIC or super admin cancels with reason
    IN_PROGRESS --> CANCELLED: PIC or super admin cancels with reason
    REVISION_REQUESTED --> CANCELLED: PIC or super admin cancels with reason
    IN_REVIEW --> CANCELLED: PIC or super admin cancels with reason
```

| Code | UI label | Gate / notes |
|---|---|---|
| DRAFT | Draft | Owner only; may delete own draft or submit. Not counted in incoming work. |
| SUBMITTED | Diajukan | Required brief fields validated; request number allocated once. |
| NEEDS_INFO | Perlu Informasi | DCM must provide actionable clarification; owner may update brief and resubmit. |
| QUEUED | Dalam Antrean | Active DCM PIC and agreed deadline required. Contributors optional. |
| IN_PROGRESS | Sedang Dikerjakan | Only assigned team or super admin can start; log first start. |
| IN_REVIEW | Menunggu Review | Every expected deliverable covered by a published review version; immutable version and authorized preview or restricted link for each deliverable. |
| REVISION_REQUESTED | Perlu Revisi | Only owner; reason mandatory; bound to current review version. |
| COMPLETED | Selesai | Owner checks acceptance and submits decision on latest published version; accepted version/time recorded. |
| CANCELLED | Dibatalkan | Reason mandatory; no further edits, preserve history. |

Overdue is a derived flag, never a separate status: current agreed deadline passed and not completed/cancelled. Unassigned is a queue filter (SUBMITTED/NEEDS_INFO), not a production status. No arbitrary progress percentages; use status and dated timeline. Users can ask PIC to cancel after assignment (shared comment/notification); PIC or super admin performs cancellation. Completed requests are immutable in P0; new work is a new linked request rather than reopening the accepted design. Super admin may cancel through authorized transitions with a reason, but may never impersonate owner acceptance. No approval override in v0.3. No auto-completion on timeout.

### 4.2 Workflow example

1. A department submits a Feeds request with seven ordered slides, each with its own copywriting, visual notes and references; supplies caption, channel, publication schedule (WIB) and requested design deadline.
2. DCM sees incoming request. If brief is incomplete, DCM sends a clarification note; requester updates and resubmits. Otherwise DCM assigns one PIC and optional collaborators, confirms a workable deadline and records reason if different from the requester's deadline.
3. Assigned team starts, produces design outside GRAFIS, and uploads/registers preview and Drive assets. PIC publishes Version 1 for review.
4. Requester sees a notification, reviews Version 1 and writes revision notes (optionally annotations in P1). Only that requester can submit a review decision.
5. DCM reads feedback, returns to work and publishes Version 2. Version 1 and its comments remain available read-only.
6. Requester checks “Saya menyetujui hasil desain versi ini” and confirms. Version 2 becomes final, status Selesai, accepted_at is recorded. Drive archive status is tracked independently; failed archival is retriable, not silently marked successful.

### 4.3 Deadline and scope rules

- Three separate date-time concepts: `upload_at` (intended publication, not actual posting), `requested_due_at` (requester's design deadline), and `agreed_due_at` (DCM's confirmed design deadline). Require future requested deadline on initial submit; require upload date/time for digital Content by default, optional for Non-Content or physical (proposed policy, template-configurable). If supplied, upload date/time must be future on initial submit and requested deadline must be on or before it. Clarification resubmission may retain unchanged dates that have elapsed, with an explicit warning; changed dates obey initial validation. Do not silently move dates. If DCM's agreed deadline exceeds upload schedule, warn, require a reason and notify owner. KPI uses design deadlines, never upload date. Minimum lead time uses the versioned, initially warning-only Content Matrix policy in §0A.
- DCM confirms agreed deadline when queuing. Default to requested value. Changes require reason, notify owner, store previous value/time/actor. Freeze original agreed deadline for baseline reporting; report revised-deadline compliance separately. No silent resetting of KPI deadlines.
- Display dates in Asia/Jakarta by default (GenBI Telkom context); store UTC timestamptz. Super admin can change organizational display zone. Form time and displayed zone must be explicit. The source field label Upload Date & Time (WIB) always uses Asia/Jakarta; show any alternate organizational timezone alongside it if changed, never label a non-WIB value as WIB.
- Requester can edit brief only in draft or needs-info. Each initial submit/resubmit captures an immutable brief revision with ordered content, references, guidelines and caption. After queueing, scope is frozen in P0; material copy/slide/brief changes require a new linked request, not silent DCM edits. Shared review feedback and audited deadline/assignment changes remain permitted. Keep change history.
- Multiple design outputs can belong to one request and share one review version/acceptance. Each slide/frame or distinct design item normally maps to one expected output; Reels scenes map to one video output by default. Every published review version covers the complete expected deliverable set; an immutable multipage PDF can cover slides via explicit page mapping. Unchanged asset references may be reused with immutable IDs. No accepted file may be overwritten. Comments may target a particular output/slide; final approval remains request-level and version-specific.

## 5. Requester experience

Navigation: **Request Saya · Notifikasi · Profil**. “Buat Request” is the primary action on the first page; do not require a second dashboard just to navigate.

| Screen | Requirements |
|---|---|
| Login | Compact brand lockup and email/password invitation login; optional Google sign-in if configured. No public role picker. Friendly unauthorized-account message. |
| Request Saya | Summary counts (active, awaiting review, completed), search by ID/title, status filter, sort by deadline/update, compact list and clear primary CTA. Mobile cards only if table unusable. Empty state with create action. |
| Buat Request | Four ordered sections: Informasi Konten, Detail Konten, The Content, Caption. Source-aligned selects; per-unit rich text and notes/references; global guidelines; draft, validation and submit. Single default template; expose template picker only if multiple active templates exist. |
| Request Detail | Request number/title, status, requested/agreed design deadline and publication schedule (WIB), PIC Requester vs PIC DCM, team, readable ordered content brief, guidelines, caption, deliverables, version selector and shared activity timeline. |
| Review | Preview or open authorized Drive link; version name and upload date; feedback thread; text revision; acceptance checklist and confirm action available only on latest version in review. |
| Notifications | Assignment/clarification, deadline changes, new review version, comments, completion/cancellation; read/unread, deep links. |
| Profile | Name, department (read-only), password/session management if supported, sign out. |

### 5.1 Source-aligned content request form (P0)

Use one active base template **Content Request** derived from `Brief GenbitizenStory May.docx`. This replaces the earlier generic category/template list. Request, Channel and Jenis are separate fields, not synonyms. The source labels below are kept in the UI (Indonesian navigation and concise hints). Required rules marked **proposed** are operational defaults, not confirmed organization-wide policies; the source explicitly marks size and orientation mandatory for physical content.

| Section / field | Control / source options | Validation / policy |
|---|---|---|
| INFORMASI KONTEN — Judul | Text | Required (proposed) |
| PIC (Requester) | Name from active account | Read-only in P0; snapshot at submit, not DCM assignee |
| Email | Verified account email | Read-only; do not copy sample email into defaults |
| Departemen | Account profile | GRAFIS addition, read-only |
| DETAIL KONTEN — Request | Feeds; Reels; Story; VBG; Cue Card/Poster; Physical; Others | Required select (proposed); Others shows required description |
| Channel | IG genbi_telU; Website; Physical | Required select (proposed); keep distinct from Request |
| Jenis | Content; Non-Content | Required select (proposed) |
| Size | Text, e.g. 1080 × 1350 px or 60 × 160 cm | Required when Request=Physical OR Channel=Physical (proposed trigger); otherwise optional, no fixed aspect ratio |
| Orientation | Portrait; Landscape | Source spells Portrait as `Potrait`; normalize display only; required for physical, optional otherwise |
| Ads | Yes; No | Explicit choice (proposed); no automated ad purchase/publishing |
| Upload Date & Time (WIB) | Date + time, Asia/Jakarta | Planned publication; required for digital Content by default (proposed); optional for Non-Content/physical |
| Deadline pengerjaan yang diinginkan (WIB) | Date + time | GRAFIS addition; required, separate from upload schedule |
| THE CONTENT — Global Design Guidelines | Rich text + request-wide references/brand assets | GRAFIS addition, optional; common logo/layout/brand instructions; no historical cabinet defaults |
| THE CONTENT — Slides / content units | Repeatable content builder below | At least one unit; active Feeds policy may limit to 7 including cover; preserve older snapshots |
| CAPTION | Rich text | Separate field, optional by default; preserve paragraphs, emoji, links and hashtags; hide for Non-Content by default (proposed, configurable) |

Optional extension fields (purpose, target audience, event details, extra notes) may be configured, not mandatory in the default brief. Do not ask requester to re-enter profile data. Preserve user-entered copy exactly, including multilingual text, names, capitalization, emphasis and punctuation. Do not rewrite content or generate designs automatically.

### 5.2 The Content builder and reference handling

The source table has columns **Slides | Copywriting | Notes/Referensi**; pages 2–7 show seven ordered slides, varying copy lengths, bold text, bullets, inline links, multiple Drive references, embedded screenshots, layout directions, highlighting and common logo instructions. Digitize this table as an interactive repeatable editor rather than one textarea or a mandatory Word/Docs upload.

- Each unit has stable ID, derived sequence/label (Slide 1, Slide 2, etc.), optional title, Copywriting rich text, Notes/Referensi rich text and zero or more labelled HTTPS links and private image/file attachments. Support multiple links/images per unit, thumbnail, remove, open and upload-state feedback. Request-level references are separate and visible alongside unit-specific references. Do not fetch external links automatically; explicit open action. Allow source file attachment only as optional supporting context, not substitute for structured brief.
- P0 add, duplicate, remove with confirmation if nonempty, reorder via drag handle plus keyboard-accessible up/down actions, collapse/expand, and persist draft. Count and numbering derive from actual units; no independently editable slide-count field. Duplicates get new IDs and may reuse immutable reference assets; reorder changes order, not identity; never detach another unit's reference. Display exact saved content on DCM and requester detail.
- Rich text P0: paragraphs/line breaks, bold/italic, ordered/unordered lists and safe hyperlinks; preserve emoji and Unicode. Use a small structured rich-text document model with safe rendering, not raw HTML. Pasting text must not lose meaningful formatting; show validation instead of truncation. Copy plain text for designers. Notes may contain explicit visual instructions (e.g. photo placement, fade transition, highlight certain words), not just links.
- Proposed unit modes (configurable; only Feeds demonstrated in source): Feeds/Story → slides or frames; Reels → scene/script rows (optional duration/timestamp field); VBG, Cue Card/Poster, Physical, Others → design items/pages/panels. Do not expand VBG abbreviation or assert an official workflow without confirmation. Request type changes that would discard work require confirmation and preserve compatible fields. One request can have one unit or many, subject to the configured cap; historical Feeds maximum is seven including cover. Copywriting may be intentionally not applicable for a design-only unit: require an explicit “Tanpa copywriting” toggle and meaningful notes/reference instead of fake text. Notes/references otherwise optional.
- Global guidelines store shared instructions once (e.g. required logos across slides); per-unit notes remain specific. Never apply the historical Arcadia logo or sample photos to future requests. Caption is for overall publication, not a seventh slide or part of the design deliverables.
- Show draft errors by section/unit; preserve draft across refresh. Final submit validates active template, conditional requirements, asset ownership/readiness, nonempty unit set and deadline rules. Draft may be incomplete. Uploaded files remain private; a validated link is not proof requester/DCM have access. Provide clear link-access warning and explicit open action.

### 5.3 Brief detail and output review

Use one reusable read-only brief renderer with the same order as the form. Desktop: compact metadata grid, “The Content” table or section list with number, rich copy and notes/references, expandable thumbnails, and Caption below. Mobile: stacked collapsible slide/scene sections, no horizontal page overflow. DCM can copy copywriting/caption without copying unrelated UI. Show original submitted brief and latest clarification revision history; old revisions do not mutate. Avoid repeated global logo instructions.

For Feeds/Story/design items, review expected outputs in unit order with slide labels and per-output comment targeting; for Reels, review the video output with text feedback (timestamp markup later). Allow complete-version PDF with explicit page-to-unit mapping. Show pending/missing previews and Drive links accurately. DCM may save partial working versions privately but must cover all expected outputs before publishing a review version. Requester can review one output at a time, navigate thumbnails, compare V1/V2 and comment on an output or whole version. “Setujui Desain” confirms the entire latest version (all outputs), not publication/actual upload; comments/revisions remain version-specific. Freehand/pin annotations remain P1.

### 5.4 Template configuration

Super admin can edit labels/options, conditional required/visible rules, field order, content unit modes and additional safe fields on template drafts. Publishing creates immutable template version; old request briefs and dropdown labels retain their original semantics even when options change. Stable keys/codes must not be renamed or reused for different meanings. Do not require an arbitrary form-builder language: use typed base fields plus a constrained schema for extensions and repeatable content. No arbitrary HTML, JS, formulas or executable conditional rules. More request types/channels may be added after validated policy/source, not hard-coded as official categories.

## 6. DCM admin experience

Navigation: **Dashboard · Requests · Tugas Saya · Kalender · Tim · Notifikasi**. Admin may also access My Requests to submit as a requester. Show personal KPI within Tugas Saya or Tim, not as a separate crowded dashboard.

### 6.1 Dashboard and queue

- Count new unassigned, in progress, awaiting review and overdue. Show assigned to me, nearing deadline (configurable, proposed 48 hours), and queue with quick filters.
- Default queue is a readable list/table: ID, request title, department, Request type, channel, Jenis, PIC DCM, agreed/requested deadline, planned upload time, status, last update (show only essential columns by default). Search title/ID; filter by status, department, request type, channel, Jenis, PIC, design deadline or upload date range; sort by deadline or newest. Pagination server-side.
- Request details include structured Informasi/Detail Konten, ordered The Content with copywriting/notes/references, global guidelines, Caption, expected deliverables, requester, previous brief revisions, file links and activity. Admin can request missing details or queue with active PIC/deadline; choose from active DCM profiles only.
- One PIC accountable; optional multiple contributors. Prevent duplicate or inactive assignments. Team changes logged; show workload before assigning. Triage by admins allowed; after queued, assignment changes by PIC/super admin. No role escalation through assignment.
- Production start, status actions and review publication gated by state machine and permissions. Use explicit action buttons, not unrestricted status dropdown. Contributors can register draft working assets; only PIC/super admin may publish review batch. Keep internal notes visibly separated from requester-visible feedback.
- Team page: 18 member rows initially, open PIC tasks, contributor tasks, awaiting review, overdue and availability (optional self-set or super-admin managed; no invasive tracking). Do not display other members' individual KPI rates publicly within DCM.

### 6.2 Review and deliverables

- Version list V1, V2, etc. sequential per request; version contains complete deliverable mapping and asset metadata with slide/item labels, explicit PDF page mapping if used, and visual thumbnail navigation. Draft uploads are private until publish. Published assets and content immutable; each revision creates a new version, including reused immutable assets as needed.
- Shared feedback threads tied to version and optional deliverable/asset; record author and time, optional replies and resolved indicator. Text is sufficient for MVP. “Minta Revisi” with required reason creates a formal decision and transition; comments alone do not change status. Review threads remain visible across versions; latest version is selected by default.
- Preview PNG/JPG/WebP directly via authorized short-lived URL; PDF safe viewer or download if supported; video/large/native files can use a restricted Drive link. No arbitrary iframe or rendering untrusted HTML/SVG.
- Admin enters or uploads final Drive deliverables. For manual mode store link + file/asset metadata, access status (unverified/verified where possible), and archive warning until checked. Automated mode creates/updates archive records via authenticated server integration. Never rely on public “anyone with link”.
- P1 annotations: image pin + rectangle/freehand optional, normalized coordinates 0..1 relative to intrinsic rendered image; link to request, exact version and asset. Zoom/resizing/mobile must preserve alignment. Provide text equivalent, undo for drawing, author/timestamp, resolve/reopen; older version annotations do not transfer silently. PDF/video annotation out of P1.

## 7. Super admin experience

Navigation: **Overview · Requests · Kalender · Tim & KPI · Pengguna · Pengaturan** (group Templates, Proker, Kebijakan, Audit, Integrasi, and Import under management/settings when functional). Audit Log available under Pengaturan; notification bell in shared shell. Super admin also has DCM/requester capabilities, subject to lifecycle rules.

- Overview: total submitted, active, completed, overdue, on-time first delivery, monthly trend, Request type/channel/department distribution, outstanding archival errors. Filters period, Request type, Channel, Jenis, department.
- Users: invite active members by approved email, assign role/department, search, activate/deactivate. No shared accounts. Preserve historical IDs and attribution when inactive. Prevent removal/deactivation/demotion of last active super admin atomically. No user self-promotion. Reassignment warnings for inactive PIC. Initial two super admins bootstrapped explicitly outside public UI via secure setup; no hardcoded credentials.
- Departments: add/update/deactivate without breaking historical request snapshot; select DCM department configuration. No hardcoded other department names. Optional organization-period filters P1.
- Templates: edit draft, preview form, publish immutable new version, deactivate templates/options for future requests; existing requests keep their original template and labels. Initial mapping is supplied in SPEC §6; compare other source forms only when received.
- Settings: branding, display timezone, deadline warning, default lead-time policy, integration connection/status, Drive root link, export configuration; restrict secrets to server-side settings/secret manager, never show token values in UI. Test integration with controlled non-sensitive fixture, separate from production data.
- Audit log: actor, action, entity, timestamp, safe before/after summaries, reason, trace ID; searchable/filterable, read-only. Never store passwords, tokens, signed URLs or unnecessary file content in audit records.

## 8. KPI and reporting

Do not invent a composite performance score. Work quantity, turnaround, deadline compliance and contribution are distinct; complexity and time awaiting requester can affect fair interpretation. Super admin sees named KPI; individual admin sees only own KPI; DCM team page shows operational workload. Date filters use organizational zone, underlying events in UTC; disclose period semantics per card.

| Metric | Definition / denominator |
|---|---|
| Active PIC workload | Distinct queued, in-progress, in-review, revision-requested requests currently owned as PIC; point-in-time snapshot |
| Active contributor workload | Distinct active requests assigned as contributor; no double count if PIC |
| Completed as PIC | Distinct requester-approved requests accepted in selected period, credited to PIC at acceptance |
| Completed participation | Distinct requester-approved requests accepted in period where member was assigned at acceptance; separate from PIC metric, no team sum inflation |
| First delivery on time | Requests with first review publication in period and baseline agreed deadline, first_review_at ≤ original_agreed_due_at; numerator/denominator visible; compare revised deadline separately if needed |
| Final completion on time | Accepted requests in period with agreed deadline at acceptance, accepted_at ≤ agreed_due_at_at_acceptance; requester delay may affect it, label separately |
| First turnaround | Median (first_review_at − first_started_at) for requests first published in period; exclude missing starts, report sample n |
| Revision rounds | Count formal revision decisions, one per published version; request-based period filter with explicit cohort |
| Overdue active | Current active non-terminal requests whose agreed deadline has passed; snapshot, not counted as completed |
| Review waiting time | Sum in-review intervals, including open interval as of now for active report; separate from production elapsed time |

PIC at first publication is captured for first-delivery metrics; PIC and contributor snapshot at acceptance captured transactionally for completed credit. Transfers and deactivated users must not rewrite history. Distinct organization totals cannot be obtained by summing contributors. Count each request once regardless of number of slides; output count is separately displayed as workload context, not an invented performance score. Planned upload date is not a KPI design deadline. Cancellations and admin overrides excluded from requester-approved completions; show separately. Zero denominator displays “—” rather than 0%. Export period, timezone and metric definitions with CSV. Approved request export includes Request type, Channel, Jenis, upload schedule, design deadlines and output count. Do not export internal notes, private reference links or rich copy by default; CSV sanitize formula-like values (=, +, -, @ etc.) and enforce authorization.

## 9. UI/UX requirements

Design direction: restrained, contemporary student-organization SaaS; editorial typography, clear hierarchy, white/off-white workspace, navy/blue as primary, minimal border treatment, restrained shadows, clear state chips. Provisional colors, not official GenBI brand guidance: #183A70 navy, #285CC4 primary (contrast test), #F6F8FC background, #172033 text, #66758A secondary, #E4E9F1 separator. Use status color plus readable label (not color alone). Font: Inter or Plus Jakarta Sans with system fallback. Rounded corners 8–14px on surfaces, consistent 4/8px spacing; icon set Lucide. Avoid gradient-heavy dashboards, generic giant KPI tiles, card-within-card grids, emojis as interface controls, excess copy, decorative hero, arbitrary progress percent, excessive animations, generic placeholder branding.

- Desktop: sidebar ~232–248px, topbar, flexible main pane; sticky header/filter if useful. Only one prominent primary action per view. Use table for admin operational data. Request details use main brief/review and right-hand status/assignment panel, collapse on mobile.
- Mobile: responsive sidebar drawer or compact nav, readable stacked form, touch targets ≥44px where feasible, no viewport overflow at 360px, sticky action bar when useful; tables either horizontal-scroll in contained region or compact mobile list. Review zoom/pan must not trap focus.
- Accessibility: semantic headings, keyboard navigation, visible focus, labels and error associations, text alternatives, contrast AA target, modal focus management, reduced-motion support.
- States: skeleton/loader, empty, error with retry, permission denied, pending external integration, invalid file, duplicate submission prevention, success confirmation and optimistic updates only with rollback. Use concise Indonesian copy (“Buat request”, “Perlu revisi”, “Belum ada request”). No lorem ipsum or implementation jargon in UI.
- Brand logo/assets pending. Use typographic GRAFIS wordmark initially; do not fabricate official GenBI/BI logos.

## 10. Technical direction and operational constraints

Recommended: Next.js App Router + TypeScript + Tailwind + small accessible UI primitives (e.g. shadcn/ui); Supabase PostgreSQL/Auth/Storage for database, roles, preview files; Google Drive API for organizational asset archive; optional one-way Sheets export/sync; deployment on a Node-capable host (e.g. Vercel). Confirm service versions and quotas when implementing. Avoid fixed-cost claims. Detailed contracts and schema are in `SPEC.md`.

- Database is single source of truth. Sheets is reporting/legacy import, not a concurrent operational data store. If Supabase is temporarily unavailable, use local Supabase during dev or a clearly labeled demo; do not downgrade production access control to a shared spreadsheet.
- Google Drive credential is distinct from user authentication. Use organization-owned account; prefer Shared Drive with appropriate permissions if available; otherwise dedicated organization account OAuth with narrowly scoped files. Manual restricted-link mode remains usable without automation credentials. Do not expose entire Drive or archive folders to all requesters.
- Backups: documented regular database export and restore drill; Drive archive retention/ownership handed over to next term. Define retention and permission review with organization (pending). No personal passwords/token logging. Production secrets kept out of Git. Use separate dev and production environments.
- Use rate-limited endpoints, validation, private asset access, RLS, transaction-safe lifecycle, audit events, and explicit error handling. No public read/write buckets or spreadsheet credentials in client.

## 11. Acceptance criteria and UAT

| ID | Scenario | Expected result |
|---|---|---|
| UAT-01 | Invite account / attempt unknown login | Invited active account allowed; unknown/inactive denied; role cannot be self-selected |
| UAT-02 | User A opens User B request, files, comments via URL/API | Denied server and database; no metadata or preview leak |
| UAT-03 | Create draft, submit valid template and refresh | Draft persists; one request ID; invalid input blocked; duplicate submit not duplicated |
| UAT-04 | Request info, owner updates, resubmits | Status/history and notification correct; other user cannot edit |
| UAT-05 | Assign PIC/contributors, change deadline | Active members only; one PIC; reason and deadline baseline preserved |
| UAT-06 | Unassigned admin tries production mutation | Denied; assigned contributor may prepare assets; only PIC/super admin publishes |
| UAT-07 | Publish V1, requester opens preview and sends revision | Published asset set visible to owner, internal notes/assets hidden, formal decision once |
| UAT-08 | Publish V2, old tab tries accept V1 | Rejected as stale; V1 history retained; owner approves V2 only |
| UAT-09 | Simultaneous accept and revision | Exactly one valid transition; no duplicate acceptance/notification |
| UAT-10 | Drive automation unavailable / invalid link | Core workflow remains; explicit manual/pending state; no fake success/public sharing |
| UAT-11 | Archive verified final result | Correct version linked; access verified when supported; retry safe and no duplicate folder/file |
| UAT-12 | KPI period, transfer, cancellation, contributor overlap | Known fixture totals match definitions; no double count; zero denominator “—”; permissions enforced |
| UAT-13 | Publish template v2 / deactivate member | Existing v1 brief retained; inactive login denied; attribution preserved; last super admin protected |
| UAT-14 | 360px mobile, tablet, desktop, keyboard-only | No page-level overflow, accessible form and review, usable list/detail, real error/empty states |
| UAT-15 | P1 image annotation after resize/zoom | Mark stays aligned to exact asset/version; text fallback, old version annotations preserved |
| UAT-16 | Unauthorized direct DB mutation, export or role escalation | RLS/grants/RPC reject; no elevated key in browser or build output |
| UAT-17 | Source-aligned form dropdowns | Exact original Request/Channel/Jenis/Ads options; Portrait display correction; separate Request and Jenis, no sample defaults |
| UAT-18 | Seven-slide Feeds brief with rich copy, notes, mixed images/links, global guidelines, caption | Add/duplicate/reorder/remove, save/refresh and submit; exact order, stable IDs, format, Unicode and reference associations preserved in DCM view |
| UAT-19 | Physical/Non-Content/Others/Reels forms | Physical requires size and orientation; non-content caption rule; Others description; scene mode preserves copy and references; hidden fields not used to bypass validation |
| UAT-20 | Publication vs requested/agreed design deadlines | WIB displayed, UTC persisted; invalid requested deadline after upload blocked; DCM late-to-publication confirmation reason logged; KPI compares design deadline only |
| UAT-21 | Clarification edits and versioned template | Old submitted brief intact; resubmission captures new revision; after queue brief frozen; v2 schema does not mutate prior option labels/units |
| UAT-22 | Publish seven-slide result with one output missing, then complete V1 | Partial publish blocked; every expected deliverable mapped; output-specific comments/review ordering; stale decision rejected; V2 reuses unchanged immutable assets; approval covers full version |
| UAT-23 | Malicious rich text URL, cross-request reference, broken private link, reorder/duplicate | Unsafe content rejected/safely rendered; private isolation enforced; link access warning accurate; duplicate gets unique unit ID and no orphaned reference |

Pilot: use 2–3 requester accounts from different departments, 3–4 DCM admins and 2 super admins (synthetic or invited approved users). Run UAT on seeded and real pilot requests with non-sensitive assets, log expected/actual evidence and severity, fix critical blockers before general rollout. Record manual/automatic Drive verification separately. Production rollout is not complete just because screens render.

## 12. Decisions still to confirm

- Validate the mapped historical Arcadia brief against current cabinet policy: mandatory fields beyond physical size/orientation, whether dropdown options are still current, allowed channel combinations, publication date rules, delegated requester PIC, unit modes for Reels/VBG/other types, current logos/brand requirements. Other actual briefs, Google Form question list, Sheets headers/anonymized records and Drive ownership model (My Drive vs Shared Drive) remain unavailable.
- Official GenBI branding, department names, role assignment list, approval for account invites, whether users should see requests from same department (default no).
- Whether admins may see named team-wide KPI (default no, super admin only), deadline/lead-time policy, handling late review and cancellation exceptions, whether owner acceptance can ever be delegated.
- Whether automation credentials, Google Cloud project, Shared Drive rights, Supabase project and hosting budget are available. Confirm file size/retention policies and organization ownership/backup procedures.

These are not blockers for local P0 development. The one supplied DOCX is mapped; do not claim that all existing forms/categories, current cabinet policy, migration, production deployment, brand compliance or live integrations are verified. No need to ask for the same sample again. Implement configurable defaults; maintain `PROJECT_STATUS.md` with confirmed vs pending items.

## 13. References for implementation

- Supabase Auth / Next.js: https://supabase.com/docs/guides/auth/quickstarts/nextjs
- Supabase RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase private storage: https://supabase.com/docs/guides/storage/serving/downloads
- Google Drive shared drives: https://developers.google.com/workspace/drive/api/guides/about-shareddrives
- Google Drive OAuth scopes: https://developers.google.com/workspace/drive/api/guides/api-specific-auth
- Google Drive storage quota errors and service accounts: https://developers.google.com/workspace/drive/api/guides/handle-errors

References retained from v0.1; recheck implementation details and service limits at setup. This v0.2 revision focuses on the supplied content brief, not a new external technology audit.


### v0.3 reference note

The Content Matrix workbook is now available as historical source; its detailed mapping is in `docs/CONTENT_MATRIX_MAPPING.md`. References elsewhere to missing Sheets sample or only one source refer to v0.2 and are superseded. Current cabinet confirmation, live Drive credentials, production roster and deployment remain pending. Visual tokens in older §9 are superseded by `DESIGN.md`.
