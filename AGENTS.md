# Working on DCM Workspace

Read [README.md](README.md) for what the app does and [docs/SETUP.md](docs/SETUP.md) for how it is configured.

## Before you hand off a change

- Run `npm run typecheck`, `npm test`, and `npm run build`. All three must pass.
- Run the typecheck before you test in the browser whenever you remove or rename a symbol. A stale reference crashes the page at runtime, and Vite won't warn you.
- Check UI changes with `npm run dev` at phone width (390px) and desktop width. Use the local login with made-up `@dcm.test` accounts.
- Commit, push, or deploy only when the user asks.

## Secrets and personal data

- Never commit credentials: `.dev.vars`, `.env*`, service account JSON keys. `.gitignore` blocks them; keep those entries.
- Keep personal data out of the repository. Code, tests, fixtures, docs, and seed data hold no real names, phone numbers, e-mails, or links from the Content Matrix or the brief document. Tests use `@dcm.test` e-mails and phone numbers like `0800 0000 0000`.
- Keep Content Matrix exports (`.xlsx`, `.csv`, `.docx`) out of Git. Delete temporary exports once you are done with them.
- The importer never reads the Content Matrix's phone-number column. Keep it that way.
- Never log or return a secret. The service account e-mail is the only part of the key the app shows, and only admins see it.

## Security rules

- The local login (`DEV_LOGIN=1`) works on localhost only. Don't widen `isLocalhost` or `devLoginEnabled` in `server/env.ts`.
- Production without Sheets credentials must keep failing with 503 `store_missing`. Never let it fall back to memory or KV.
- Every request that changes data stays JSON and same-origin. The guard in `server/app.ts` checks `Origin` (or `Sec-Fetch-Site`) and the content type; don't add routes that skip it. The one body that isn't JSON is `POST /photos`: raw bytes as `application/octet-stream`, still Origin-checked, with the image type read from the bytes (`sniffImage`), never from the name or the header.
- The server decides permissions. `shared/workflow.ts` defines who may run which action, and the API enforces it. Hiding a button in the UI changes nothing on its own.
- Accounts: PJ sign up with a name, a division and a password (`/auth/signup`), or with Google, after which Onboarding asks for the name, the division and a password. Every account keeps a password: `/bootstrap` returns `needsPassword` and Root holds the app on Onboarding until one is set. Names are the sign-in id, compared with `nameKey` in `server/password.ts`, and stay unique: sign-up, a profile rename and an admin rename all check them. Password hashes live only in the `credentials` tab (PBKDF2-SHA256, 100k iterations, the Workers limit) and never travel with `User` objects. Admins come in with Google (`ADMIN_EMAILS`) or are promoted in Pengguna, where they can also set a temporary password.
- New accounts (sign-up and Google) start `pending`. Until an admin approves them in Pengguna, Root shows `AwaitingApproval` instead of the app, and the `approved` guard in `server/app.ts` refuses them every request, calendar and activity route with 403 `pending_approval`. They can still finish Onboarding, set a password and sign out. `awaitingApproval` in `shared/workflow.ts` is the one test for this; use it on both sides. Accounts an admin adds, and anyone made admin, are `active`.
- Deleting an account (`DELETE /users/:id`, `Store.deleteUser`) blanks its Users row and its Credentials row in place instead of removing them, so no row number shifts under another writer. Requests and activity keep the names saved on them. Admins cannot delete themselves, an ADMIN_EMAILS address or the last active admin. A device still holding a deleted account's session gets 401 `account_deleted`, and Root shows `AccountDeleted` until the person goes back to sign-in, which clears the cookie.
- A PJ picks a division once. After that `PATCH /me` refuses a change and only an admin moves them, because the division decides whose requests they read.
- Sessions are signed cookies carrying the account's `sessionEpoch`. Logout, a password change, an admin reset and a block raise it, which ends every cookie issued before. Never issue a cookie without the current epoch (`startSession`).
- Limits live in `server/limits.ts` (per isolate plus the Cache API, per data centre): sign-in per name, per address and per both; sign-up per address, counting every attempt; Google sign-in per address; writes per account. A path that needs fresh data on a request reads `snapshot("recent")`, never `snapshot(true)`, so a caller can't force one Sheets read per request. `snapshot(true)` is for writes under a lock.
- API bodies are capped (256 KB, 4 MB for `/import/*` and `/proker-tracker/import`, 16 MB for `/photos`) and must be `application/json` by media type, except a photo upload. Routes that read a body without a schema use `jsonObject()`.
- Tracker Proker (`server/proker.ts`, `shared/proker.ts`, `src/pages/proker/`) is for active admins only. Every route under `/proker-tracker` goes through `auth`, `approved` and `dcmAdmin`, reads included. Its tabs are their own cache group (`store.tracker()`), never part of `snapshot()`, so tracker rows stay out of `/bootstrap`, `/calendar`, requests, notifications and the Content Matrix sync. A tracker task never changes a request.
- `/bootstrap` sends settings through `visibleSettings()`: the Content Matrix link is for admins only. Error messages from Google name no account and no sheet, since the public `/health` can return them.

## Architecture

- `shared/` runs in both the browser and the Worker, so it uses no DOM and no Node APIs.
- All storage goes through `Store` in `server/store/store.ts`. Row updates go through `mutate`, which re-reads the row and checks its `version`.
- Push notifications (`server/push/`): devices live in the `push_devices` tab, one row per browser keyed by a hash of its endpoint, and are server-only like credentials. `notify.ts` decides who hears about a change from the request before and after it; keep the rule that the actor, inactive accounts and repeat recipients are dropped (`finish`). Sending runs after the response (`notify` in `server/app.ts`, like `kickSync`) and never throws. The daily reminders (`reminderMessages`, one message per person) ride on the first signed-in request after 07:00 WIB (`kickReminders`), since Pages has no cron; `Store.claimDay` makes sure only one isolate sends them. Endpoints must belong to a known push service (`isPushEndpoint`), so the server can't be made to POST elsewhere. The encryption is checked against RFC 8291's own example in `tests/push.test.ts`; keep that test passing.
- Slide photos are the exception: files go to the R2 bucket bound as `PHOTOS` (`server/photos.ts`), and a slide keeps only their ids and names. An upload is visible to its uploader only until a request uses it; then `canSeePhoto` follows `canView` for that request. A save may add only the saver's own uploads (`checkNewPhotos`); an admin may add any.
- The service account gets 60 Sheets requests a minute. Read through `snapshot()`, and never send one Sheets request per row or per user in a loop.
- The Worker gets little CPU per request on Cloudflare's free plan. Heavy parsing (XLSX files, the Sheets import) runs in the browser.
- To add a column or a tab, add it to `server/store/tables.ts` and bump `SCHEMA_VERSION`. Running isolates cache the schema check for an hour, so without the bump they skip the new header and drop its values.

## UI

- People from other divisions who send requests are called PJ (penanggung jawab) in the UI. The role value in code and data stays `requester`. The UI says "divisi"; code and data say `department`. The importer keeps matching the Content Matrix's own "Departemen" headers.
- UI copy is Indonesian and informal ("kamu"). Code comments and docs are English.
- Keep copy plain. A button names its action ("Kirim hasil desain"). An error says what went wrong and how to fix it. Use no em dashes.
- The look: a charcoal page with solid colour blocks, each with its own ink, after the brand gradient #8DEAB4 to #0065FF. Use the tokens in `src/styles.css`, never literal colours. Blocks are `.block-blue` (white ink), `.block-mint`, `.block-sky`, `.block-mist`, `.block-amber` (dark `on-block` ink) and `.block-ink`; each sets `--block-muted` and `--block-chip` for text and chips inside it. White on mint fails contrast, so the gradient (`bg-brand`, `bg-brand-x`) only goes where no text sits: meters, the brand mark, the current chart column.
- Controls: round white chips (`bg-chip text-on-chip`) for header buttons, search and pickers. Never a native `<select>`: use `SelectField` or `Select` from `ui.tsx`, or `Dropdown` for a custom trigger. Its menu follows the theme (`bg-raised`, an `ice` row under the pointer, an `orbit-deep` check) and is portalled to the nearest `<dialog>` so sheets don't clip it. Use `bg-accent text-on-accent` for primary buttons and selected states (blue with white text in the light theme, mint with dark text at night). Blue text and links use `orbit-deep`.
- Two themes. Night (`.theme-night` on `<html>`, set before first paint by `public/theme-boot.js`) is the default: charcoal `mist` page, `surface` panes. The light theme is a choice in Akun. Sign-in screens call `useNightTheme()` and are always night. Paint panes with `bg-surface`; anything that floats over content (sheets, toasts, the confirm dialog) with the opaque `bg-raised`; hovers with `hover:bg-surface-hover`.
- Type: Plus Jakarta Sans for body text (`text-label` 12, `text-meta` 13, `text-body` 15, `text-title` 17, `text-h2` 20, `text-h1` 24); Barlow Condensed for titles through `.title-page` (page titles) and `.title-block` (block and section titles), uppercase; DM Mono (`font-mono`) for codes, counts, dates in chips and status tags.
- Radius tells you what a thing is: `rounded-card` (28px) for cards and blocks, `rounded-tile` (18px) for tiles and inputs, `rounded-tag` for tags that only inform, `rounded-full` for things you press, and `rounded-sheet` (32px) for sheets and dialogs.
- Glass goes on chrome that content scrolls under: `.glass-dark` on the floating tab bar and the side rail (dark in both themes), `.glass` on `FloatingBar` and an inner page's `PageHeader` once the page scrolls. Put a `view-transition-name` (the `vt-*` classes) on the glass element itself, never on an ancestor: that ancestor becomes the backdrop root, and the blur then sees nothing behind the bar.
- Anything that changes a request's status, someone's role, block or password, deletes settings rows, imports, or logs out (`useSignOut()`, since it clears the drafts on the device) asks first through `useConfirm()` (`src/components/Confirm.tsx`); focus starts on "Batal". The finished action then shows a toast, which is a solid flash block.
- Build from `src/components/ui.tsx` (Button, Card, Pill, Notice, Tabs, Segmented, Chips, the form fields) and `src/components/RequestBits.tsx` before you write new markup. Every data region has a loading skeleton shaped like its content, an error state with a retry, and an empty state.
- Filters, tabs, the calendar month, and the selected day live in the URL. Update them with `{ replace: true, preventScrollReset: true }` so the page keeps its scroll position.
- Touch targets are at least 44px on phones. Smaller visuals (the `sm` button, `Segmented size="sm"`) carry the `HIT` pseudo-element in `ui.tsx`, which widens the hit area.
- Motion stays short and answers what the user did: view transitions between pages (`viewTransition` on links and `navigate`), direction-aware slides for tabs, wizard steps, and calendar months, `press` feedback on buttons, and `scaleX` for progress bars. Never animate `width`. `src/styles.css` switches animations off under `prefers-reduced-motion`.
- From `lg` up, navigation is the dark glass side rail in `src/app/Shell.tsx` (`SideRail`), 100px wide with its inset, and the page is centred in what is left. The logo and the avatar hold its ends; the + and the destinations sit centred between them. Installing the app lives in Akun, not on the rail. Anything fixed that should centre over the page, such as `FloatingBar`, offsets itself by the rail.
- Charts follow the dataviz rules: one hue for one series, figures counted from real requests only, a label on the one or two values that matter, and a hover and focus tooltip for the rest. No donuts: part-to-whole is ranked bars. The Home dashboard pieces are in `src/components/Dashboard.tsx`.
- The sign-in loop and the clips in the PJ onboarding tour (`src/components/Tour.tsx`) are a Remotion project in `motion/`. Its README says how to render them and copy them into `public/motion/`. Tour steps point at controls through `data-tour` attributes; keep them when you move those controls.
- Swipes use `useSwipe` from `src/lib/gestures.ts`. Put `touch-pan-y` on the swiped element so vertical scrolling still works.

Layout traps this codebase already hit:

- An element with a running transform animation becomes the containing block for its `position: fixed` children. Page animations use `backwards` fill, and `FloatingBar` renders through a portal to `document.body`. Keep both.
- To hide a component that sets its own `display` (such as `inline-flex`), use a variant like `max-sm:hidden`. A plain `hidden` loses to the base class in Tailwind's CSS order.
- Don't give fixed-height items `flex-1` inside a `flex-col` parent; they collapse to nothing. Use `w-full shrink-0 sm:flex-1`.
- A `grid` without a column template on phones (`grid gap-3 md:grid-cols-2`) gets one implicit `auto` column, sized by its widest child. One long name in a `truncate` line then widens every card past the screen, and `overflow-x: clip` on the body hides it instead of scrolling. Write `grid grid-cols-1 gap-3 md:grid-cols-2`. Check overflow by each element's box (`getBoundingClientRect`), not by `scrollWidth`, and test with long titles, names and links.
- `inputClass` drops its `w-full` default when you pass a width. Two width utilities on one element resolve by stylesheet order, not by the order you write them.
- A slide direction is computed during render from a ref that changes only when its key (tab, step, month) changes. Setting it in an effect, or on every render, restarts the animation under StrictMode.
