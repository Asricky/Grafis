# Content Matrix mapping — historical evidence and migration contract

Source: `Content Matrix Genbi 25.26 - Main Dashboard.xlsx` (user supplied, seven sheets). Inspected cell values and workbook validation metadata on 9 December 2026. This is a historical operating reference, not a confirmed Eskalasi policy, current member roster, or permission to import/publish. No source contacts, private links or row-level personal identities reproduced here.

## Sheet inventory and boundaries

| Sheet (exact name) | Inspected used range | Meaning / treatment |
|---|---|---|
| `Sheet10` | A1:L42 | Historical counter/statistical summaries; not authoritative for import or KPI |
| `🖼️ || template` | A1:D22 | Template/sample reference link; do not fetch or assume access |
| `Dashboard | READ ME 📌` | A1:AA50 | B6 operational rules; B22:E29 workflow; reference samples, contact lists, counters; no automatic roster seed |
| `Timeline Proker 📆` | A1:PA246 | Proker calendar grid, labels in B:E, multi-week/day columns; distinguish event dates from request posting; do not treat visual timeline as approved current dates |
| `Request Design 🎨 CONTENT` | A1:CB36 | Five horizontal period blocks; headers row 6, title fields at B/R/AH/AX/BN |
| `Request Design 🎨 Non CONTENT` | A1:BM22 | Five horizontal blocks; headers row 6, title fields B/O/AB/AO/BB |
| `LIST PROGRAM KERJA CONTENT` | A1:F30 | Rows 6–11 routine proker; 16–30 non-routine; notes explicitly exclude Live Report and include only feed/story publication, with some other labels in list; use as reference, not full master data |

Template sheet may contain embedded visual examples; no remote link was followed. Inspect original file privately if parser or operational details need confirmation. No actual app code or DB available in this handoff.

## Existing rules (Dashboard B6, B22:E29)

| Evidence | New app behavior (proposal, approval required) |
|---|---|
| Weekdays 08:00–20:00, Saturday only 08:00–15:00; operating days Mon–Fri | Store working days separately from service hours; Saturday not counted in production by proposed default. Confirm holidays and interpretation. |
| Creative Design needs 7 working days | Working-day target from queued/brief accepted (proposed anchor); not an automatic overwrite of agreed deadline |
| Feed max 7 slides incl cover | Policy count actual ordered units; no separate count input; WARN initially |
| PJ contacts assigned Content Management staff via WA group; H-9 counted from reporting in group | Replace group confirmation with in-app first submission timestamp and notification as proposed digital equivalent; historical H-9 anchor is “deadline” (confirm meaning); no automated WhatsApp message |
| Unclear/rejected brief may be revised personally | NEEDS_INFO and owner resubmission; Reject in legacy data not automatically cancellation |
| Design revisions max 2; copy/information revisions max 2; workflow description says max 2 revision opportunities | Separate categories/counters as rules explicitly distinguish; confirm whether combined cap also intended. Comments don't count. No frozen brief rewrite. |
| Revisions no later than H-2 agreed upload | Configurable cutoff; calendar basis proposed; WARN until approved |
| Live Report notice H-7 | Coverage date anchor, calendar basis proposed; explicit date if enabled |
| No response H+2 escalation to PJ Content Management, Ketua/Wakil Departemen; direct request to DCM head prohibited for department heads | In-app triage age indicator/routing via assigned liaison; no automatic bypass or disclosure of contacts; confirm time basis |
| Max 4 contents in one week | Scope unspecified (department/requester/org); OFF by default until confirmed; proposed Monday–Sunday WIB per dept; distinct content requests, not slides |
| 7-step intake → group notification → brief check → internal assignment → review → revision loop → upload | Keep tested request lifecycle, separate publication tracking after owner acceptance; no auto-posting |

All rules preserved as reference in PRD §0A.3; thresholds editable in versioned config, initial warning-only/disabled for ambiguity. Never claim these are current cabinet policy.

## Request field mapping

CONTENT blocks B:P, R:AF, AH:AV, AX:BL, BN:CB (15 columns each; one spacer between). NON CONTENT blocks B:M, O:Z, AB:AM, AO:AZ, BB:BM (12 columns each; one spacer). Period labels row 2 NOV–DES, JAN–FEB, MAR–APR, MAY–JUN, JUL–AUG. Some block headings show 2025 even when data says 2026: do not infer row year from block label. Confirm header aliases and hidden/blank cells from actual workbook; do not depend solely on fixed index for future workbooks.

| CONTENT field | NON CONTENT field | Proposed canonical target |
|---|---|---|
| Judul Konten / Judul Konten / Nama Proker External (header variant) | Nama Proker / Judul Konten / Nama Proker External | title; non-content single title may also be proker candidate, not automatic match |
| Nama Proker | Not separately present | work_program_id + snapshot after approved mapping; optional/ad hoc |
| Nama Departemen | Nama Departemen | approved department mapping and snapshot |
| Nama PJ | Nama PJ | requester historical label; must resolve identity separately; never create auth from name |
| Link Brief / Copywriting | Link Brief / Copywriting | optional external brief reference (actual hyperlink or valid URL, preserve label), not imported structured content |
| Jenis Konten | Jenis Konten | format_code, source label; Jenis=Content/Non-Content from sheet, not same field as format |
| Tanggal Pengajuan | Tanggal Pengajuan | historical submission date/precision; not synthesized app event |
| Tanggal Posting (MM/DD/YYYY in one header) | Tanggal Posting / Print | historical planned date/precision; source does not prove actual posting |
| Status | Status | raw legacy status only; safe mapped display with unverified marker |
| PJ Desain | PJ Desain | historical designer(s), possible multi-value or `None [Sosmed]`; do not infer production PIC if ambiguous |
| PJ Sosmed | Absent | historical publisher label, do not infer actual publish event |
| Hasil Desain | Hasil Desain | restricted external link/reference, unverified; no accepted asset/version manufactured |
| Link Postingan | Absent | legacy URL if valid; does not prove actual timestamp or verified posting |
| phone number | phone number | private source metadata; exclude from public/UI/export/default import unless explicitly authorized and necessary |
| PJ content | PJ content | historical coordinator label, approved alias/identity mapping required |

## Exact validation options and proposed mapping

Source XML standard data validations (not just observed cells):

- CONTENT `G7:G28` and corresponding format ranges: `[IG] Reels`, `[IG] Story`, `[IG] Feed - Carousel`, `[IG] Single Feed`, `Tiktok`, `Live Report`.
- NON CONTENT `F7:F22` and corresponding ranges: `Template Live Report`, `VBG`, `Banner`, `Sertifikat`, `Video Vertikal`, `Poster`, `Etc (Detailin di Content Brief)`.
- Department validation in both: `Inti`, `Dewan Pengawas`, `Exconn`, `Risdik`, `Ekraf`, `Internal`, `DCM`. Dashboard uses `Dewas` abbreviation; Sheet10 and proker list use `Humas`; proker list also uses `MEDKRE`. Do not silently merge Exconn/Humas or DCM/MEDKRE; ask owner to approve aliases and period. Old names retained in source snapshot; roster not seeded from data validation names.
- CONTENT status generally `Done,OnGoing,Reject`; J8 additionally allows `Upload Only`. NON CONTENT `Done,OnGoing,Reject`. `Upload Only` is a proposed work mode, not canonical lifecycle state. Raw legacy status stays in staging; Done ≠ requester acceptance, actual publication or on-time delivery; OnGoing unknown production stage; Reject may mean unclear brief, rejected work or cancellation; blank unknown. Never set canonical completed/accepted from raw value.
- Designer and social assignment validations are personal historical names, with inconsistencies and multi-assignee entry; not replicated as account seeds. Content contacts and numbers on Dashboard are private.

| Source format | Stable suggested code | Request / channel / unit defaults (proposed, validate against active template) |
|---|---|---|
| [IG] Reels | ig_reels | Reels / IG / scene group → 1 video |
| [IG] Story | ig_story | Story / IG / frames → expected output per frame |
| [IG] Feed - Carousel | ig_feed_carousel | Feeds / IG / slides → per slide; policy cap 7 |
| [IG] Single Feed | ig_single_feed | Feeds / IG / one slide/output |
| Tiktok | tiktok | proposed video Request + TikTok channel; add only via new template, scene group → 1 video |
| Live Report | live_report | proposed Live Report Request, explicit coverage date and scoped plan/assets; no automatic publish |
| Template Live Report | template_live_report | non-content design item(s), explicit intended output |
| VBG | vbg | VBG / configured channel / items |
| Banner | banner | Physical if printed else compatible digital Request; dimension/orientation condition applies only to physical |
| Sertifikat | certificate | physical or digital design item; no compulsory printing inference |
| Video Vertikal | vertical_video | video Request / scene group → 1 video |
| Poster | poster | Cue Card/Poster or Physical / item(s) |
| Etc (Detailin di Content Brief) | other_non_content | Others / meaningful explanation / explicit output strategy |

Preserve DOCX original options and canonical keys; don't rename existing enums. Add format to new template version with compatibility table and safe validation. Proposed new types/channel only after checking implementation; optional legacy field for old rows; retain old request snapshots. Caption default conditional by Jenis/publication context; no unnecessary marketing fields. Example proker list (not current roster): Jobs & Comps, GenBITizen Story, BI News and Update Berita Ekonomi, GenBI Graduate, GenHealth, Kasih GenBI, Pustaka GenBI, etc. Routine/non-routine classification based on LIST rows 5–30; verify spelling and aliases; historical period not assumed active Eskalasi.

## Data quality / dry-run findings

Method: counted rows with non-empty title cell at each of five row-6 blocks starting row 7; excluded `[Example]` by explicit prefix. This is a **candidate count, not valid/imported unique requests**. Blank title plus formula/link placeholders not counted. No dedup, date reconciliation, external access checks or production writes performed.

| Period block | CONTENT titled rows incl examples | NON CONTENT titled rows incl examples |
|---|---:|---:|
| NOV–DES | 17 (1 example) | 8 (1 example) |
| JAN–FEB | 19 | 3 |
| MAR–APR | 18 | 3 |
| MAY–JUN | 12 | 3 |
| JUL–AUG | 3 | 0 |
| Total | 69 | 17 |
| Excluding explicit example | 68 | 16 |

84 candidate historical rows total; not 84 valid or unique requests. Before example exclusion CONTENT observed status Done=60, blank=7, Reject=2; NON CONTENT Done=16, blank=1. Dashboard B37/F37 and D48:F50 shows cached total 73 (59 Content +14 Non Content), Done 72 (57+15), OnGoing 0; Sheet10 total 67 with other counters not aligned. These are historical displayed values, not recalculated formula truth. Do not reconcile by changing records to match a dashboard; calculate from approved normalized facts and document exclusions. Other problems: serial dates vs free text Indonesian months vs multiple dates (e.g. one posting cell has two/three dates); year anomalies (2025 in 2026 context, 2024 in current period block); missing design/publishing assignments; inconsistent abbreviations/spellings, names with multiple assignees; links represented by `>>Link<<`, `here`, labels and formulas/hyperlinks; some rows contain placeholders or blank statuses; no versioned proof of approval, original agreed deadline or actual submission time of day. No raw private URLs/contacts copied here.

## P1 importer acceptance / privacy

Read XLSX server-side or offline with a maintained parser after dependency review; size/zip/row limits; no macros/formula eval, no remote fetch; extract cached display text and hyperlink target only where valid. Header detection validate per block; preserve provenance (source hash, sheet, block, row, header alias, raw normalized value). Resolve duplicate title/proker/date candidates with human review, not title-only dedup. Distinguish date-only, full local datetime, multi-date/range, ambiguous invalid/year mismatch; handle Excel date system and styles. No invented midnight timestamp used as SLA fact. Store source rows in private staging separate from live requests; superadmin only, sanitized preview and issue codes, no PII in test fixtures. Dry-run no mutation of operational DB; same hash+source row key idempotent, changed workbook requires mapping review. No live import or KPI without explicit authorization, current roster/alias mapping, accepted batch and actual source evidence. Even after approved import, historical unknown acceptance/deadline remain null/unknown and excluded from metrics. Source document retained private, ignored by Git, not included in public pack or uploads. See SPEC §0A.D.
