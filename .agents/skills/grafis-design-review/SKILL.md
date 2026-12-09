---
name: grafis-design-review
description: Apply GRAFIS DESIGN.md and inspect real responsive UI changes for Eskalasi Liquid Glass quality, accessibility, and preservation of working role-specific workflows. Use before and after any GRAFIS UI implementation.
---

# GRAFIS design review

Read repository AGENTS.md, DESIGN.md, PRD.md/SPEC.md §0A, PROJECT_STATUS.md and actual affected route/components before changing UI. These source docs and existing security invariants govern; this skill is a checklist, not permission to override them. Do not scaffold/rebuild app or install a new library just for style. Use existing framework, Inter, Lucide, exact public/brand assets; no private user data in screenshots.

1. Audit baseline: locate actual shared tokens/shell/primitives, identify affected roles/actions and required UI states. Capture real rendered before screenshots where possible (not mock). Verify current local health using repo documented setup. Never print credentials, reset DB, or change auth.
2. Implement design system incrementally: glass on navigation/functional chrome only, solid readable tables/form/review, one title/primary action, clean typography/whitespace, status semantics, no filler, generic cards or fake controls. Preserve all existing routes/permissions/transactions, accessibility and data behavior. Use supplied mascot sparingly and preserve exact image. Reuse components/tokens.
3. Review actual browser screenshots after changes at 360/390/768/1280/1440, with loading/empty/error and populated states. Inspect layout/focus, no horizontal page overflow/covered content; mobile safe area, keyboard navigation, labelled fields, readable glass contrast, reduced transparency/motion/forced colors. Use available official browser tooling or existing Playwright, WebKit if available. Emulation is not a physical-device test. Check actual screenshot at native size, compare to DESIGN.md, fix material issues and recapture. No placeholder UI or screenshot-only mock as evidence.
4. Run existing lint/typecheck/build/e2e and relevant DB/domain checks when changes touch workflow. Verify real requester submission/review, DCM queue/assignment, superadmin settings/KPI; confirm no new fake stats or permission leak. Do not weaken tests or mark unrun as passed.
5. Record before/after screenshot paths, viewport/method, concrete design issues fixed, accessibility findings, functional regression results, outstanding deviations in docs/DESIGN_QA.md; update PROJECT_STATUS.md with actual evidence. If browser/credentials unavailable, disclose exact blocker and perform available non-destructive checks. Never claim implementation visual signoff without actual inspection.
