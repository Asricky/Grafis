# Eskalasi design QA

9 December 2026. Applied `.agents/skills/grafis-design-review/SKILL.md` and `DESIGN.md` to the existing Next.js app. Evidence is actual Chromium rendering against local Supabase Auth/PostgreSQL/Storage and the production Next build. Only synthetic local users/briefs appear. No generated/mock screenshots, source workbook contacts or production records were used.

## Baseline and capture method

Before UI changes, `scripts/design-capture.mjs before` captured Request Saya, DCM dashboard/queue, superadmin settings and named KPI at 360/390/768/1280/1440 × 1000. Login baseline is 1280 × 720 (its initial filename was corrected to `login-1280.png`). The baseline app used its existing dev server. Baseline typecheck/lint/20 tests/13 pgTAP passed; browser baseline had seven passes and one ambiguous status locator failure caused by Next dev's live indicator. That locator now checks the actual success text. The first build completed after initial styling began, so it is not an untouched visual baseline build.

Final captures use `GRAFIS_PREVIEW_URL=http://127.0.0.1:3000` with `node scripts/design-capture.mjs final`. Login and all role routes are captured at five exact widths, height 1000. The capture also selects synthetic v0.3 seven-unit drafts/approved requests for editor/detail/review screenshots at each width. E2E captures new admin/catalog/policy/calendar routes at the same five widths and viewport height 1000. Existing workflow E2E captures populated editor/review at width 360, height 900. Full-page images include fixed navigation at its capture position; content can scroll above it and bottom padding reserves space for final controls.

| Evidence | Local path pattern (ignored by Git) |
|---|---|
| Original appearance | `docs/design-evidence/before/{user1,admin01,superadmin1}-*-{360,390,768,1280,1440}.png` |
| Original login | `docs/design-evidence/before/login-1280.png` |
| Final login | `docs/design-evidence/final/login-{360,390,768,1280,1440}.png` |
| Final three-role lists/dashboard, settings/KPI | `docs/design-evidence/final/{user1,admin01,superadmin1}-*-{width}.png` |
| New routes | `docs/design-evidence/final/_admin_{programs,liaisons,policies,settings}-{width}.png`, `_calendar-{width}.png`, `_dcm_team-{width}.png` |
| Seven-unit editor/detail and review focus | `docs/design-evidence/final/workflow-{editor,review}[-content]-{width}.png` |
| Complete legacy workflow | `docs/screenshots/brief-editor-360.png`, `review-360.png` |

The original logo and 1254×1254 RGB mascot were inspected and used unchanged. The pale image background is retained. Login uses a desktop split composition and omits the illustration on narrow mobile screens so the form remains visible; operational pages do not repeat the mascot. Inter is local; icons are existing Lucide.

## Inspected findings and corrections

Actual images were opened for desktop login, mobile login, requester/DCM queues, settings, policy table, calendar, editor and review. Floating navigation uses material; brief text, review, form fields and data remain on solid readable surfaces. The desktop sidebar scrolls independently to reach all admin links. Mobile has four navigation destinations, accessible drawer and safe-area/bottom spacing. Requesters can discover their calendar from navigation.

Corrections made during inspection: stronger input boundaries and visible keyboard focus; 44px mobile controls and section links; wrapping mobile page headings; contained horizontal scrolling for policy/data tables; responsive agenda instead of a compressed month grid; weekday alignment and WIB month boundary; spacing between request section links; chronologically sorted agenda; configured form section ordering without discarding fields; readable reduced-transparency navigation.

Production CSS optimization initially kept only the prefixed `backdrop-filter:none` declaration, leaving Chromium's standard blur active. Declaration order was corrected and the production-browser test now asserts computed `backdropFilter === 'none'` after the reduction override. Drawer Escape closes it and returns focus to its opener; Tab is trapped while workspace content is inert. Reduced-motion and forced-colors rules are present. Native labelled fields, rich editor labels, skip link, real section anchors, status text and explicit manual/unverified publication/Drive labels remain.

Control border `#7e90a8` against white is approximately 3.3:1. Main text `#17263d`, muted text `#52657c` and brand `#2463ba` on white exceed 4.5:1 for text; glass contrast was visually inspected over the actual pale canvas. This is a token/control review and targeted browser check, not a complete WCAG or assistive-technology audit.

## Verification and limits

All five viewport widths have automated page-overflow checks on new operational routes and the three role routes; editor/detail captures also check overflow. Actual browser tests cover login/invite, persisted editor, references, seven outputs, current-version decisions, manual archive, actual PDF page bounds, publication permissions and filtered calendar. Database tests retain immutable snapshots and role isolation.

WebKit is not installed (`webkit.executablePath()` was checked). Safari, physical iPhone/Android, VoiceOver/NVDA, 200–400% zoom, comprehensive contrast measurement, every loading/error state, slow-network behavior and large-data UX have not been signed off. Browser emulation is not a physical-device test. Tables intentionally scroll inside their container on narrow screens. Human cabinet/role UAT is pending. See `PROJECT_STATUS.md` and `UAT.md` for measured final check results; do not treat this as blanket production accessibility approval.
