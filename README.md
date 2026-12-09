# GRAFIS — Eskalasi Edition

**GenBI Request and Flow Information System** · *From Request to Creation.*

Internal creative request, review and workflow management for GenBI Telkom University. Upgrade documentation v0.3, 9 December 2026. This is an incremental handoff for an existing running local project, not a replacement codebase.

## Start here — apply to existing repository

1. Preserve the working app and current git changes; take a safe snapshot/branch if appropriate. Extract this pack into the existing GRAFIS root. Replace old planning `PRD.md`, `SPEC.md`, `PROMPT.md`; add `DESIGN.md`, `docs/CONTENT_MATRIX_MAPPING.md`, `public/brand/` and optional `.agents/skills/`. **Merge** this README into your existing README rather than losing actual setup instructions. Do not replace AGENTS.md, PROJECT_STATUS.md, migrations, code, database or local credentials. The supplied status is already in your repo/attachment; use its latest version. Original workbook and DOCX should be local private ignored inputs if needed, not public assets or Git.
2. Open same repo in VS Code/Codex. Send: “Read AGENTS.md, DESIGN.md, README.md, PRD.md, SPEC.md, PROMPT.md, PROJECT_STATUS.md and docs/CONTENT_MATRIX_MAPPING.md. Execute PROMPT.md as an incremental upgrade of the existing application. Preserve working code/data/security and verify before/after. Start now.”
3. Verify actual commands and env from existing repo. Prior status reports Next.js 16.5.1, local Supabase/Docker, `npm run dev` at 127.0.0.1:3000, ignored `.local/accounts.json`. Do not copy secrets, reset database or passwords. Reported checks (prior, not rerun here): typecheck/lint/build pass, 20 tests incl 12 PostgreSQL subtests, 13 pgTAP assertions, 8 E2E tests. Production hosting, real Drive automation and official roster still pending. Do not present these prior results as current upgrade evidence.

## Files

| File | Purpose |
|---|---|
| DESIGN.md | Mandatory design tokens, asset use, responsive Liquid Glass rules, screen composition, accessibility and visual QA |
| PRD.md | v0.3 product delta in §0A plus preserved v0.2 functional baseline, new UAT-24–33 |
| SPEC.md | v0.3 additive technical contract in §0A plus preserved baseline schema/commands/security/testing |
| PROMPT.md | Execute actual upgrade, phased verification, no rebuild |
| docs/CONTENT_MATRIX_MAPPING.md | Exact historical workbook fields/dropdowns/rules, ambiguity, candidate counts and migration gate |
| public/brand/eskalasi-mascot.webp | Exact user-selected mascot asset, pale background retained |
| public/brand/eskalasi-logo.webp | Supplied cabinet logo (not replacement for official GenBI/BI logos) |
| .agents/skills/grafis-design-review/SKILL.md | Optional project-local design QA skill; read directly if discovery unavailable |

## Upgrade scope

- Visual: Celestial Liquid Glass, glass navigation and controls with readable solid content, supplied Eskalasi assets, existing Inter/Lucide, no AI slop. Use DESIGN.md as governing visual guide.
- Product: workbook-aligned formats, proker, PJ Content/PJ Desain/PJ Sosmed responsibilities, versioned policy warnings, manual publication tracking and scoped calendar, advanced filters/remaining P0 controls. Retain DOCX-based brief, three roles, immutable revisions and complete review/owner approval, Supabase as source of truth, separate KPI and archive.
- Historical rules are not automatically active Eskalasi rules. Default WARN/OFF for ambiguity; confirm lead-time anchor, weekly quota scope, Saturday working-day treatment, revision count relationship, roster/aliases and periods. No automatic production import, auto-posting, WA integration or fake Drive verification.
- P1 after P0: private legacy XLSX dry-run with explicit mapping and approval; optional Sheets one-way reporting and annotations. Existing historical data cannot establish owner acceptance, original deadline or actual posting. No PII in seed data.

## Optional Codex skills

The included local skill is a plain instruction file, not a VS Code extension or npm dependency. Place it at `.agents/skills/grafis-design-review/SKILL.md` (project root) and start a new Codex session if needed. Use `$grafis-design-review` if discovered; otherwise directly instruct Codex to read the file. Merge a short rule in existing AGENTS.md: before UI edits read DESIGN.md; before completion perform the design QA checklist. Official current plugin examples: OpenAI Build Web Apps (https://github.com/openai/plugins/tree/main/plugins/build-web-apps), relevant skills frontend-app-builder, frontend-testing-debugging, react-best-practices, supabase-best-practices. If available from Codex Plugins UI, install with user approval only; do not assume availability in every VS Code version. No need to install a third-party skill or new runtime packages to begin. Older openai/skills catalog is deprecated, prefer official current plugin. See https://developers.openai.com/plugins/build/skills and https://github.com/openai/skills. Existing Playwright tests remain primary verification; no extra package solely for design effect.

## Inputs and boundaries

This pack was prepared from existing v0.2 docs, one historical Word brief, current PROJECT_STATUS.md, supplied Content Matrix XLSX and user-provided logo/mascot. The source code and running repo were not available to this documentation pass. No actual implementation, migrations, test execution, production deployment, import or skill installation has been performed. Codex must inspect actual code, implement, verify and append evidence to PROJECT_STATUS.md. The pack excludes original private workbook/brief, secrets, personal data and demo accounts. Confirm organizational policy and roster; configure approved Drive/Supabase/SMTP/hosting and conduct human UAT before rollout. Use safe fallbacks and report unresolved issues. v0.3 §0A in PRD and SPEC supersedes earlier generic design, missing spreadsheet source and build-from-scratch assumptions; remaining v0.2 baseline retained.

## Implemented local application — 9 December 2026

The preceding sections are the supplied upgrade brief. Implementation evidence is now in [PROJECT_STATUS.md](PROJECT_STATUS.md), [Content Matrix implementation](docs/CONTENT_MATRIX_IMPLEMENTATION.md), [design QA](docs/DESIGN_QA.md) and [UAT](docs/UAT.md). Actual setup/production bootstrap instructions are preserved in [docs/SETUP.md](docs/SETUP.md); integration limits remain in [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md).

For the existing populated local environment, use the existing `.env.local` and accounts, and apply migrations without resetting:

```powershell
npm ci
npm run db:start
npx supabase migration up --local
npm run dev
```

Open http://127.0.0.1:3000/login. For the production build locally, run `npm run build` followed by `npm start`. Docker/Supabase must also be running. Do not run seed/reset/password repair for an ordinary upgrade. Clean disposable first-time setup and production invitations are documented in SETUP.md. Credentials, original workbook/brief and local screenshots stay ignored.

For browser checks beside an existing app server, build first, keep port 3000 available for the configured invitation redirect, then run `$env:GRAFIS_TEST_PORT='3100'; npm run test:e2e`. The runner owns port 3100 and stops its server afterward. `npx tsx scripts/verify-quota-race.ts` uses a uniquely named disposable database in the local `supabase_db_grafis` container for the concurrent hard-quota check.

Git is prepared on branch `main` with local author name `asricky` and origin `https://github.com/Asricky/Grafis.git`. GitHub authentication was verified as Asricky. No remote push or public hosting is implied. After reviewing the local commit, publish using `git push -u origin main` when ready. Committing source does not provision Supabase/SMTP/Drive or deploy a public website.
