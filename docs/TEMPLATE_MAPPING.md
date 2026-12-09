# Content Request source mapping

Baseline: SPEC §6 and the private `Brief GenbitizenStory May.docx`. The source is historical, not an official current policy. Original files remain untouched and DOCX is ignored by Git.

Direct inspection of `word/document.xml` on 8 December 2026 confirmed three tables and five dropdown controls. Only option labels and structural counts were extracted; personal names, emails, images, links and historical dates were not copied into fixtures. Source pages/table mapping comes from the supplied PRD/SPEC; rendered page count was not independently measured.

| Section / source field | Implemented storage / control | Origin |
|---|---|---|
| Informasi Konten: JUDUL | typed title, draft and immutable submission | Source field; required is proposed |
| PIC / EMAIL | verified active account, submission identity snapshots | Source fields; account autofill is GRAFIS |
| Departemen | profile department, submission name snapshot | GRAFIS addition |
| Request | feeds: Feeds; reels: Reels; story: Story; vbg: VBG; cue_card_poster: Cue Card/Poster; physical: Physical; others: Others | Exact content-control choices |
| CHANNEL | ig_genbi_telu: IG genbi_telU; website: Website; physical: Physical | Exact content-control choices |
| Jenis | content: Content; non_content: Non-Content | Exact content-control choices |
| SIZE / ORIENTATION | meaningful size text; portrait: Portrait; landscape: Landscape | Physical requirement from source; original spelling `Potrait` normalized |
| ADS | explicit Yes/No; boolean false accepted | Exact source choices |
| UPLOAD DATE & TIME (WIB) | Asia/Jakarta input converted to UTC | Source field; conditional requirement proposed |
| Deadline pengerjaan | requested, agreed, original agreed and accepted deadline | GRAFIS addition, separate from publication |
| The Content: Slides | stable UUID content_units; derived ordering | Source repeated rows; count is dynamic, never fixed at seven |
| Copywriting | structured rich-text documents per unit | Source formatting, paragraphs, emphasis and lists |
| Notes/Referensi | structured notes and multiple labelled HTTPS/private-file references | Source mixed links and visual references |
| Global Design Guidelines | request-level document and references | Proposed consolidation of repeated directions |
| Caption | separate rich-text field, never an expected output | Source standalone caption |

Proposed modes: Feeds=slide, Story=frame, Reels=scene (one video output), other formats=item. Only Feeds is evidenced by the supplied example; VBG is deliberately not expanded. Default cap 50, required metadata, upload rules, Non-Content caption policy, and Others description are proposed defaults. Template versions retain stable codes, labels, modes and policies; historical submissions include the exact config.

`tests/fixtures.ts` supplies a synthetic seven-slide Feeds example with varied copy, bold/list/emoji, selected multi-reference units, shared guidelines and caption, plus Physical and Reels fixtures. `scripts/synthetic-png.ts` creates local geometric PNGs for private Storage testing. Seed identities and departments are labelled Demo and are not an approved roster.

Other briefs, current Google Form definitions, Sheets headers/data, approved roster and brand files were not supplied. No legacy migration has been performed. The constrained editor supports label/options, modes, max units, upload/caption policies, activation and draft/publish. It supports up to 12 optional/required typed extension fields (text, textarea, number, date, select, HTTPS URL), validated in PostgreSQL and normalized into requests.brief_json. Rich-text/file extension types and a general conditional-rule editor are not implemented; source physical requirements remain invariants. The live preview shows sections/options/extension inputs without creating a request.
