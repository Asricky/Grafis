# GRAFIS

**GenBI Request and Flow Information System** · *From Request to Creation.*

Internal creative request and workflow management for GenBI Telkom University. Starter documentation v0.2 — 8 December 2026. This is the implementation handoff, not a running website.

## Start here

Extract the four Markdown files into the root of the `grafis` GitHub repository (replace old starter filenames, not existing app code):

```text
grafis/
├── PRD.md
├── SPEC.md
├── PROMPT.md
└── README.md
```

Open the repository in Codex and send:

> Read README.md, PRD.md, SPEC.md, and PROMPT.md in full. Execute PROMPT.md now. Build the actual GRAFIS P0 application using the source-aligned Content Request form and repeatable content builder. Do not stop at planning, scaffolding, or mock UI. Test the full requester–DCM–approval flow and keep PROJECT_STATUS.md updated. Use local Supabase and manual restricted Drive links when external credentials are unavailable. Report actual test results, deviations and blockers.

## Documents

| File | Purpose |
|---|---|
| [PRD.md](PRD.md) | Product scope, roles, business workflow, exact brief field choices, content builder, review, UI/UX, KPI and UAT |
| [SPEC.md](SPEC.md) | Technical architecture, relational model/ERD, source mapping, constrained template schema, rich text and file handling, authorization, lifecycle commands, integrations, testing |
| [PROMPT.md](PROMPT.md) | Codex implementation instruction; implement, test, fix and hand off a real application |
| [README.md](README.md) | Starter context, how to begin, current assumptions and pending inputs; later updated by Codex with real run commands |

## What changed in v0.2

The only existing request reference supplied is `Brief GenbitizenStory May.docx`, a historical ARCADIA Content Request Form (7 pages). We extracted original dropdown options from Word content controls and observed seven slide rows, rich copywriting, visual notes, multiple hyperlinks/images, repeated logo instructions and separate caption. The source mapping is already included in SPEC §6. No need to attach the same DOCX again to start coding; optionally provide it privately for verification, not a public repo. Personal contact details, real photos and source links are not distributed with this pack.

- Four form sections: Informasi Konten, Detail Konten, The Content, Caption; original Request, Channel, Jenis, Orientation and Ads choices seeded. Source `Potrait` displayed as `Portrait`.
- Replace flat script textarea with dynamic ordered slides/frames/scenes/items; copywriting + notes + multiple labelled links/private reference images per unit, global guidelines, optional caption.
- Separate requester PIC from DCM PIC and planned upload date/time (WIB) from design deadlines; track separate KPI baselines.
- Versioned templates and submitted brief snapshots; stable unit IDs; expected-output mapping, per-output feedback and whole-version approval. Complete review required before publication to requester.
- Prior three roles, 18 DCM + 2 super admins as planning counts, private storage/RLS, workload/KPI, and minimal UI remain. Annotation P1, Sheets one-way sync P1; manual Drive link and text review P0.

## Setup direction and status

Recommended Next.js/TypeScript/Tailwind, Supabase PostgreSQL/Auth/private Storage, Google Drive archive, optional Sheets reporting. Codex should inspect existing repo, use compatible packages, migrations and local Supabase, then document actual setup commands and tests. This bundle does not supply application source, runtime, accounts or credentials. Do not commit secrets or use shared spreadsheets/localStorage as production database. Drive automation must be configured and verified with authorized organization credentials; manual restricted links are usable without API. No fake connected states.

## Confirm later (not local implementation blockers)

- The sample is one historical Feeds brief, not proof of current cabinet rules for all request types. Confirm options/required fields, upload-date policy, delegated PIC, modes for other formats, official brand assets and minimum lead time. Global guidelines, unit modes/caps, deadline field and conditional policies are proposed GRAFIS defaults. Do not hard-code Arcadia or historical publication date. Default PIC Requester is account owner; delegated contacts are future/configurable, do not change authorization.
- Current Google Form questions/other briefs, approved department/user roster, current Sheets headers and anonymized records, Drive ownership/permissions, Supabase and hosting credentials are not provided. No migration, live integration, source-code implementation or UAT has been performed by this handoff.
- Default requester sees own requests only; DCM sees team workload and own KPI, super admin sees all named KPIs. Display timezone Asia/Jakarta; planned upload field labelled WIB always uses Asia/Jakarta. Private reference images, account invites and complete review are required in P0. Annotations and optional sync follow working P0.

Maintain PROJECT_STATUS.md during implementation, and document source mapping, setup, integration and actual UAT evidence under docs/. Do not treat planning artifacts as a finished application.
