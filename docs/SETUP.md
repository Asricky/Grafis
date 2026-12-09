# Setup and operating guide

Requires Node 22.14+ (compatible Node LTS recommended), npm, Docker Desktop with Linux containers, sufficient disk/RAM for Supabase, and free ports 3000 / 54320–54324. Use the committed npm lockfile. Supabase CLI is installed as a dev dependency; no global installation is required.

```powershell
npm ci
npm run db:start
./scripts/configure-local.ps1
npm run seed
npm run dev
```

Open http://127.0.0.1:3000/login (localhost also works). The setup helper refuses to overwrite `.env.local`; use `.env.example` to configure an existing environment manually. Never print or commit server keys. CLI `supabase status` can print local keys: keep its output private. `.env.local`, `.local/accounts.json`, test artifacts, node_modules and DOCX are ignored.

The seed refuses non-loopback URLs, production NODE_ENV and missing `GRAFIS_DEMO_SEED=true`. It creates real Supabase Auth users and matching profiles: 2 super admins, 18 DCM admins and 3 requesters; no login bypass. Every user receives a random password. Credentials persist in ignored `.local/accounts.json`. Reruns preserve existing passwords and skip fixture creation if requests already exist. To regenerate an entire **disposable local test database**, run `npm run db:reset` then `npm run seed`; reset removes local records and files. Never point reset/seed at production.

| Local account | Role |
|---|---|
| superadmin1@grafis.test, superadmin2@grafis.test | super_admin |
| admin01@grafis.test … admin18@grafis.test | dcm_admin |
| user1@grafis.test … user3@grafis.test | requester |

Read passwords locally with `Get-Content .local/accounts.json`. These are individual synthetic accounts for local testing only. Seed requests cover all lifecycle statuses. All departments/people/briefs/images are synthetic, not imported organization data. No public signup/role selector exists.

## Verification

```powershell
npm run typecheck
npm run lint
npm test
npm run test:db
npm run build
npx playwright install chromium
npm run test:e2e
```

Unit/isolated database tests use PostgreSQL WASM (PGlite) with test-only auth/storage schema shims; this is not the application database or a production integration substitute. pgTAP uses the actual local Supabase database. Playwright requires seeded local Auth/Storage and uses `npm run start` (build first) on port 3000. It creates additional synthetic requests and stores browser evidence under docs/screenshots. Test process can need OS permission to start Chromium, Docker or tsx on restricted Windows hosts.

Regenerate database types after migrations: `npx supabase gen types typescript --local > lib/database.types.ts` (PowerShell 7 UTF-8 or the setup pattern using WriteAllLines with UTF8Encoding). Check generated output for successful generation before replacing a file.

## Production setup

1. Create a separate Supabase project and Node hosting account. Deploy migrations with Supabase CLI after reviewing them, configure `.env` connection values and keep server credential server-only. Disable public signup, enable invited email/password login, configure SMTP, site URL and redirect allowlist, and verify email delivery. Local Supabase CLI 3 uses `[auth.email] enabled=true` for email login and global `auth.enable_signup=false` for public signup.
2. Insert an approved official department using privileged SQL. Set `BOOTSTRAP_DEPARTMENT_CODE` (default DCM), `BOOTSTRAP_SUPER_ADMIN_EMAILS` to at least two approved addresses, APP URL and server key. Run `npm run bootstrap -- --confirm-bootstrap`. The explicit script invites those users and grants profiles; no public bootstrap endpoint exists. Review account names, delivery and audit records.
3. Set invite redirects to deployed `/auth/accept` for standard Supabase invitation tokens in the URL fragment. `/auth/callback` supports PKCE codes. Local Mailpit delivery, invitation acceptance and password setup have been verified; real production SMTP/template delivery remains to be verified.
4. Build (`npm run build`) and run on Node (`npm start`) or import on a compatible host. Set runtime/build public env variables and HTTPS domain; configure stable Server Actions encryption key if running multiple instances. Adjust platform upload limits or switch to signed direct upload for large-host limits. No production deployment is claimed.
5. Confirm official departments/roster/policies, Drive ownership/access, backup/restore, rate limits and audit retention. Run the complete UAT/security suite on staging before admitting real users. Current known gaps are in PROJECT_STATUS.md.

## Backups and shutdown

For real environments enable provider backups, periodically export database schema/data via approved tooling, and test restore into an isolated staging project; Storage objects and Drive permissions need separate retention/restore plans. No restore drill has been performed here. Stop the app with Ctrl+C; stop Docker services with `npx supabase stop` (keeps local database backup). Docker Desktop startup can be needed after reboot. Avoid `--no-backup` unless intentionally discarding local test data.
