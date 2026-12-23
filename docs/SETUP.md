# Setup guide

This guide takes DCM Workspace from an empty Google Cloud project to a live site at `https://dcmworkspace.pages.dev`. It takes about 30 minutes.

You need:

- A Google account. A personal Gmail account works best: Google blocks service-account keys by default in organizations created after May 3, 2024.
- A Cloudflare account.
- Node.js 22.22 or newer, and this repository with `npm install` already run.

You collect five values along the way and store them as Cloudflare secrets:

| Secret | What it is | Where you get it |
|---|---|---|
| `GOOGLE_SERVICE_ACCOUNT` | The service account's JSON key file | Part 1, step 3 |
| `SHEET_ID` | The database spreadsheet's link or ID | Part 1, step 4 |
| `GOOGLE_CLIENT_ID` | The OAuth client ID for Sign in with Google | Part 1, step 7 |
| `ADMIN_EMAILS` | E-mails that always get the Admin role | You choose |
| `SESSION_SECRET` | A random string that signs login cookies | You generate it in Part 3 |

## Part 1: Google Cloud

### 1. Create a project

1. Open <https://console.cloud.google.com/projectcreate>.
2. Name the project `dcm-workspace`. If the form shows a Location field, keep "No organization".
3. Click **Create**, then pick the new project in the project picker at the top of the console.

### 2. Turn on the Google Sheets API

1. Open <https://console.cloud.google.com/apis/library/sheets.googleapis.com>.
2. Check that the project picker shows `dcm-workspace`, then click **Enable**.

The app reads and writes spreadsheets by ID, so it needs this API only. Leave the Google Drive API off.

### 3. Create the service account and its key

The service account is the robot user that reads and writes the database spreadsheet for the app.

1. Open **IAM & Admin > Service Accounts** (<https://console.cloud.google.com/iam-admin/serviceaccounts>) and click **Create service account**.
2. Name it `dcm-sheets` and click **Create and continue**.
3. Skip the optional role and user steps and click **Done**. Spreadsheet sharing gives the account its access, so it needs no project role.
4. Copy the account's e-mail from the list. It looks like `dcm-sheets@dcm-workspace-123456.iam.gserviceaccount.com`.
5. Open the account, go to **Keys > Add key > Create new key**, choose **JSON**, and click **Create**. Your browser downloads the key file.

Store the key file outside the project folder and never commit it. Whoever holds it can edit every spreadsheet you share with the account. If the file leaks, delete that key on the same **Keys** tab and create a new one.

If Google refuses with `iam.disableServiceAccountKeyCreation`, an organization policy blocks keys in your project. Create the project with a personal Gmail account and no organization, or ask your Google Workspace admin to exempt the project.

### 4. Create the database spreadsheet

1. Open <https://sheets.new> and name the new spreadsheet `DCM Workspace DB`.
2. Click **Share**, paste the service account e-mail, choose **Editor**, untick **Notify people**, and click **Share**.
3. Copy the spreadsheet's link from the address bar. `SHEET_ID` accepts the whole link or only the ID between `/d/` and `/edit`.

Leave the spreadsheet empty. On its first request the app creates six tabs (`users`, `requests`, `activity`, `departments`, `programs`, `settings`), writes their header rows, and fills `departments` with the departments from the Content Matrix.

If you open the spreadsheet by hand:

- Keep tab names and header cells as they are. The app finds every column by its header text.
- Leave the `id` and `version` columns alone. The app uses `version` to stop two people from overwriting each other.
- Put your own notes and formulas in a separate tab. The app rewrites whole rows in its own tabs.
- Use **File > Version history** to undo a bad edit.

### 5. Prepare the Content Matrix for import

The **Impor Content Matrix** page accepts the Content Matrix in two ways:

- **Google Sheets link.** Share the Content Matrix with the service account e-mail as **Viewer**, then paste its link on the import page. The page shows the e-mail with a copy button.
- **Excel file.** In the Content Matrix, choose **File > Download > Microsoft Excel (.xlsx)** and upload the file. This needs no sharing.

Both ways read every Request tab plus LIST PROGRAM. The importer skips example rows, never reads the phone-number column, and marks rows you imported before so you don't import them twice.

### 6. Set up Sign in with Google

1. Open **Google Auth Platform** (<https://console.cloud.google.com/auth/overview>) and click **Get started**.
2. Under **App information**, enter `DCM Workspace` as the app name and your e-mail as the user support e-mail.
3. Under **Audience**, choose **External**. Requesters from other divisions sign in with their own Google accounts.
4. Under **Contact information**, enter your e-mail. Accept the user data policy and click **Create**.
5. Open the **Audience** page, click **Publish app**, and confirm. The status changes to **In production**.

The app asks Google for name, e-mail address, and profile picture only. Google requires no app verification for these basic scopes, so publishing takes effect at once. Until Google verifies your brand, the sign-in prompt leaves out the app name and logo. Brand verification needs a homepage, a privacy policy, and a domain you verify in Google Search Console. An internal tool can skip it.

### 7. Create the OAuth client ID

1. Open **Google Auth Platform > Clients** (<https://console.cloud.google.com/auth/clients>) and click **Create client**.
2. Set **Application type** to **Web application** and name it `DCM Workspace web`.
3. Under **Authorized JavaScript origins**, add all three:
   - `https://dcmworkspace.pages.dev`
   - `http://localhost`
   - `http://localhost:5173`
4. Leave **Authorized redirect URIs** empty. The Google sign-in button needs no redirect.
5. Click **Create** and copy the **Client ID**. It ends in `.apps.googleusercontent.com`.

The app never uses the client secret, so don't store it anywhere.

Google can take from five minutes to a few hours to apply new origins. If the sign-in popup says the origin is not allowed, wait before you change anything. If you add a custom domain later, add its origin here too.

### 8. Quotas

The Sheets API allows 300 read and 300 write requests per minute per project, and 60 of each per minute per user. The service account counts as one user, so the app gets 60 reads and 60 writes a minute. The app reads all its tabs in one request, caches the result for 20 seconds, and retries with backoff when Google answers with HTTP 429. A division-sized team stays far below the limit. If someone sees "Kuota Google Sheets sedang penuh", they can try again a minute later.

## Part 2: Try it locally (optional)

`npm run dev` works without any Google setup. It stores data in `.wrangler/state` and shows a local e-mail login on localhost. To test with Google:

1. Create a second spreadsheet for tests and share it with the service account as **Editor**. Keep experiments out of the real database.
2. Print the key file as one line:

   ```powershell
   node -e "console.log(JSON.stringify(JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8'))))" C:\path\to\key.json
   ```

3. Open `.dev.vars` (the first `npm run dev` creates it) and fill in:

   ```ini
   GOOGLE_CLIENT_ID=<client ID from step 7>
   SHEET_ID=<link to the test spreadsheet>
   GOOGLE_SERVICE_ACCOUNT=<the one-line key from step 2>
   ```

4. Stop `npm run dev`, start it again, and open <http://localhost:5173>.

Git ignores `.dev.vars`, so these values stay on your computer. The Vite dev server sends the `Referrer-Policy: no-referrer-when-downgrade` header that Google asks for when you test sign-in on `http://localhost`. The local login (`DEV_LOGIN=1`) works only on localhost, 127.0.0.1, and [::1]: the server ignores it on every other host.

## Part 3: Cloudflare Pages

Run these commands in PowerShell from the project folder.

1. Sign in to Cloudflare. Wrangler opens your browser:

   ```powershell
   npx wrangler login
   ```

2. Create the Pages project:

   ```powershell
   npx wrangler pages project create dcmworkspace --production-branch main
   ```

   Check the address the command prints. If Cloudflare gave the project a different `pages.dev` address, add that address to the OAuth client's origins (Part 1, step 7).

   If Wrangler answers `A project with this name already exists` (code 8000002), the project is already in your account from an earlier run. Skip to step 3.

3. Store the service account key. This command reads the key file without printing it:

   ```powershell
   Get-Content C:\path\to\key.json -Raw | npx wrangler pages secret put GOOGLE_SERVICE_ACCOUNT --project-name dcmworkspace
   ```

   Replace `C:\path\to\key.json` with the real path of the key file. Google names it after the project, such as `dcm-workspace-1a2b3c4d5e6f.json`, and it is usually in Downloads. To copy the path, Shift+right-click the file in File Explorer and choose **Copy as path**. If PowerShell answers `Cannot find path`, Wrangler still saves an empty secret, so run the command again with the right path.

4. Generate and store the session secret. It never appears on screen:

   ```powershell
   node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))" | npx wrangler pages secret put SESSION_SECRET --project-name dcmworkspace
   ```

5. Store the other three. Each command asks for the value:

   ```powershell
   npx wrangler pages secret put SHEET_ID --project-name dcmworkspace
   ```

   ```powershell
   npx wrangler pages secret put GOOGLE_CLIENT_ID --project-name dcmworkspace
   ```

   ```powershell
   npx wrangler pages secret put ADMIN_EMAILS --project-name dcmworkspace
   ```

   `ADMIN_EMAILS` takes a comma-separated list. Accounts on the list get the Admin role every time they sign in. Admins can promote other members later on the **Pengguna dan peran** page.

6. Check that all five names are there. Wrangler shows names, never values:

   ```powershell
   npx wrangler pages secret list --project-name dcmworkspace
   ```

7. Create the R2 bucket for slide photos, once. R2 must be turned on for the Cloudflare account (**R2 Object Storage** in the dashboard). The free tier covers 10 GB:

   ```powershell
   npx wrangler r2 bucket create dcmworkspace-photos
   ```

   `wrangler.toml` binds it as `PHOTOS`. Without the bucket, photo uploads answer 503 and everything else keeps working.

8. Turn on push notifications, once. Make a key pair and store both halves as secrets. The private key never leaves the two commands below:

   ```powershell
   node scripts/vapid-keys.mjs > vapid.tmp
   (Get-Content vapid.tmp | Select-String '^VAPID_PUBLIC_KEY=').Line.Split('=', 2)[1] | npx wrangler pages secret put VAPID_PUBLIC_KEY --project-name dcmworkspace
   (Get-Content vapid.tmp | Select-String '^VAPID_PRIVATE_KEY=').Line.Split('=', 2)[1] | npx wrangler pages secret put VAPID_PRIVATE_KEY --project-name dcmworkspace
   Remove-Item vapid.tmp
   ```

   Keep the pair once it is in use: a new pair makes every device turn notifications on again. Without the secrets, the notification switch and prompt stay hidden and everything else works.

9. Deploy:

   ```powershell
   npm run deploy
   ```

   The script builds the app and uploads `dist` together with the API in `functions/`. It always deploys to the production branch `main`, whatever Git branch you have checked out, so the production secrets apply.

10. Open <https://dcmworkspace.pages.dev/api/health>. A reply of `{"ok":true,"store":"sheets"}` means the app reached the spreadsheet, and its tabs now exist in it.

Never set `DEV_LOGIN` in Cloudflare. Secret changes apply to the next deployment, so run `npm run deploy` after you change one.

## Part 4: First run

1. Open <https://dcmworkspace.pages.dev> and sign in with an address from `ADMIN_EMAILS`.
2. Fill in your profile.
3. Open **Akun > Pengaturan dan aturan** and review the request rules, departments, and programs (proker).
4. Open **Akun > Impor Content Matrix** and import the Content Matrix (Part 1, step 5).
5. Ask the DCM team to sign in once. Then, on **Akun > Pengguna dan peran**, make them Admin and set their team roles (PIC, design, social media) and the departments each PIC handles. New requests from a department go to its PIC.
6. Share the link with the other divisions. Each person signs up with a name, a division and a password, or with Google. A new account can send and follow its own requests right away. It sees its division's requests and the other divisions' plans only after an admin approves it on **Akun > Pengguna dan peran**. Home tells admins how many accounts are waiting.

To install the app on a phone: in Chrome on Android, open the menu and choose **Install app**. On an iPhone, open the site in Safari and choose **Share > Add to Home Screen**. The **Akun** page shows the same steps.

## Part 5: Deploy from GitHub (optional)

`.github/workflows/deploy.yml` checks every pull request to `main` (typecheck, tests, build). After a merge or a push to `main` it runs the same checks and deploys. Contributors need no Cloudflare access. Changes that touch only Markdown files, `docs/` or `motion/` deploy nothing.

It needs two repository secrets. Add them before the workflow first reaches `main`, or that run fails at the deploy step:

1. In the Cloudflare dashboard, open **My Profile > API Tokens > Create Token > Create Custom Token**. Give it one permission, **Account, Cloudflare Pages, Edit**, and under **Account Resources** pick only the account that holds `dcmworkspace`.
2. Store the token. The command asks for the value, so it stays out of your terminal history:

   ```powershell
   gh secret set CLOUDFLARE_API_TOKEN --repo Asricky/Grafis
   ```

3. Store the account ID, which `npx wrangler whoami` prints:

   ```powershell
   gh secret set CLOUDFLARE_ACCOUNT_ID --repo Asricky/Grafis
   ```

After you change a Cloudflare secret, run the workflow by hand: **Actions > Check and deploy > Run workflow**. `npm run deploy` still works, but it uploads the files on your computer, so pull `main` first.

Anyone with write access to the repository can push to `main` and so deploy. To require a review, the repository's owner adds a rule for `main` under **Settings > Rules > Rulesets** that requires a pull request with one approval.

## Security notes

- Every deploy also stays online at its own address, such as `https://1a2b3c4d.dcmworkspace.pages.dev`, with the same secrets and the same spreadsheet. After a deploy that fixes a security issue, delete the older deployments in the Cloudflare dashboard (**Workers & Pages > dcmworkspace > Deployments**) or with `wrangler pages deployment delete <id> --project-name dcmworkspace`.
- The app limits failed sign-ins, sign-ups and changes per account and per network, counted per Cloudflare data centre. Pages Functions can't use Cloudflare's rate-limit binding. For a hard limit, move the app to a custom domain on a Cloudflare zone and add a WAF rate-limiting rule for `/api/auth/*`. The free plan includes one rule.
- Logging out, changing a password, an admin's password reset and a block all end every open session of that account.
- Cloudflare's free plan allows 100,000 Function requests a day. Static pages don't count, only `/api`. Someone flooding the API can use that up and stop the app until the next day. A WAF rule on a custom domain stops that too.

## Troubleshooting

| Message or symptom | Cause | Fix |
|---|---|---|
| "Database belum dikonfigurasi" | `SHEET_ID` or `GOOGLE_SERVICE_ACCOUNT` is missing | Store both secrets, then deploy again |
| "Terlalu banyak percobaan" or "Terlalu banyak perubahan" | Too many failed sign-ins, sign-ups or changes in a short time | Wait 15 minutes (sign-in), an hour (sign-up) or 10 minutes (changes) |
| "Google Sheets API belum diaktifkan" | The API is off in the project that owns the key | Do Part 1, step 2, and wait a few minutes |
| "Service account belum punya akses" | The spreadsheet isn't shared with the service account | Share it as Editor (database) or Viewer (import) |
| "Spreadsheet tidak ditemukan" | `SHEET_ID` points to the wrong spreadsheet | Copy the link again and store it |
| "Google menolak kunci service account" | Someone deleted or disabled the key | Create a new key and store it as `GOOGLE_SERVICE_ACCOUNT` |
| "Login Google belum aktif" | `GOOGLE_CLIENT_ID` is missing | Store it, then deploy again |
| The sign-in popup says the origin isn't allowed | The address isn't in the client's JavaScript origins | Add it (Part 1, step 7) and wait |
| "Kuota Google Sheets sedang penuh" | More than 60 Sheets requests in one minute | Try again a minute later |

## Replacing secrets

- **Service account key:** create a new key (Part 1, step 3), store it as `GOOGLE_SERVICE_ACCOUNT`, deploy, then delete the old key in Google Cloud.
- **Session secret:** store a new one with the command from Part 3, step 4, and deploy. Everyone has to sign in again.
- **Spreadsheet:** to start over, make a new empty spreadsheet, share it with the service account, store its link as `SHEET_ID`, and deploy. The old spreadsheet stays untouched.

## Sources

- [Get your Google API client ID](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)
- [OAuth app production readiness](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview)
- [Manage app audience](https://support.google.com/cloud/answer/15549945)
- [Google Sheets API usage limits](https://developers.google.com/workspace/sheets/api/limits)
- [Restricting service account key creation](https://docs.cloud.google.com/organization-policy/restrict-service-accounts)
