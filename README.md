# DCM Workspace

Request tracker for the DCM (Digital Creative Multimedia) division of GenBI Telkom University. Other divisions send design requests. The DCM team checks each brief, designs, gets approval, and publishes. Everyone who signs in sees the shared content calendar.

The app is a mobile-first PWA with a desktop layout. It runs on Cloudflare Pages and keeps its data in a Google Sheets spreadsheet.

To put it online, follow [docs/SETUP.md](docs/SETUP.md).

## How it works

### Roles

- **Requester:** anyone who signs in with Google. Before the first request, they fill in name, department, and WhatsApp number. Requesters see their own requests and those of their department.
- **Admin:** the DCM team. Admins see every request, move requests through the workflow, and manage users, rules, departments, programs, and imports. An admin can hold team roles (PIC, design, social media) and act as PIC for departments. A new request goes to its department's PIC.

E-mails in the `ADMIN_EMAILS` secret get the Admin role at every sign-in. Admins can promote or block anyone else on **Pengguna dan peran**.

### Workflow

The statuses follow the "Flow Request Content" sheet of the Content Matrix:

| Status | Shown as | What happens next |
|---|---|---|
| `submitted` | Menunggu cek brief | An admin accepts the brief, returns it, or rejects the request |
| `needs_brief` | Brief perlu dilengkapi | The requester fixes the brief and sends it again |
| `in_progress` | Sedang didesain | An admin sends the design |
| `in_review` | Menunggu review | The requester or an admin approves it or asks for a revision |
| `ready` | Siap tayang | An admin marks it as published |
| `done` | Selesai | An admin can reopen it |
| `rejected`, `cancelled` | Ditolak, Dibatalkan | An admin can reopen it |

Upload-only requests skip design: accepting one moves it straight to `ready`. Every action lands in the request's history.

### Rules

The defaults come from the "Rules Request Content" sheet. Admins change them on **Pengaturan dan aturan**. Each rule runs in one of three modes: off, warn (the requester has to confirm before sending), or block (only admins can go past it).

| Rule | Default |
|---|---|
| Lead time before the publish date | 7 workdays, warn |
| Slides in a feed carousel | 7 at most, block |
| Revisions | 2 for design and 2 for copywriting, block |
| Last day for revisions | 2 days before publishing, warn |
| Notice for live reports | 7 days ahead, warn |
| Requests per department per week | 4, warn |
| Escalation | Flags requests that wait 2 days or more |

Admins also set holidays, whether Saturday counts as a workday, and service hours.

## Stack

- React 19, React Router 8, and TanStack Query 5, built with Vite 8 and Tailwind CSS 4
- API: Hono 5 on Cloudflare Pages Functions (`functions/api/[[path]].ts` hands every `/api` call to `server/app.ts`)
- Data: Google Sheets API v4 through a service account. Local development uses Wrangler's KV store.
- Sign-in: Google Identity Services. The server verifies Google's ID token and keeps the session in a signed HttpOnly cookie.
- PWA: web manifest, plus a service worker that the build generates (`scripts/vite-sw.ts`)
- Tests: Vitest

## Run it locally

You need Node.js 22.22 or newer.

```powershell
npm install
```

```powershell
npm run dev
```

Open <http://localhost:5173>. The first run creates `.dev.vars` with a random session secret and the local login turned on. Open **Login lokal untuk pengujian**, type any e-mail, and pick a role. Data stays in `.wrangler/state` until you delete that folder.

`npm run dev` starts Vite on port 5173 for the app and Wrangler on port 8788 for the API. Vite forwards `/api` to Wrangler.

To try Google sign-in and a real spreadsheet on your computer, see [Part 2 of the setup guide](docs/SETUP.md#part-2-try-it-locally-optional).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app and the API with local storage |
| `npm run build` | Builds the app into `dist` |
| `npm run preview` | Builds, then serves `dist` and the API with Wrangler on port 8788 |
| `npm run typecheck` | Checks the types of the app and the API |
| `npm test` | Runs the unit and API tests |
| `npm run icons` | Regenerates the PWA icons from `brand-src/eskalasi-logo.png` |
| `npm run deploy` | Builds and uploads to the `dcmworkspace` Pages project as production |

## Project layout

```text
src/        React app: pages, components, hooks, and the XLSX reader
server/     API: routes (app.ts), sessions, Google clients, storage
shared/     Code both sides use: types, workflow, rules, dates, Content Matrix importer
functions/  Cloudflare Pages entry point for /api
public/     Static files: manifest, security headers, brand images, icons
scripts/    Dev runner, icon generator, service worker plugin
tests/      Vitest suites, with made-up data only
docs/       Setup guide
```

## Data

The database spreadsheet holds one tab per table. The app creates missing tabs and header columns by itself.

| Tab | Contents |
|---|---|
| `users` | Accounts, roles, team roles, department, WhatsApp number |
| `requests` | Brief, schedule, status, revision counts, results |
| `activity` | Every action taken on a request |
| `departments` | Departments and the other names they go by |
| `programs` | Programs (proker) and their department |
| `settings` | Rules and organization settings, stored as JSON |

Each row carries a `version` number. When two people edit the same request, the second save fails with a conflict and asks for a reload instead of overwriting the first.

Request codes look like `DCM-2612-001`: the year, the month, and a counter that restarts each month.

The Content Matrix import runs in the browser. The admin uploads an `.xlsx` file, or the API fetches the spreadsheet with the service account and passes Google's reply through untouched. Either way, the browser does the parsing, which keeps the API within the CPU limit of Cloudflare's free plan.
