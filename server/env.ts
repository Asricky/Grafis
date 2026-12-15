/** Bindings available to the Pages Functions. Every value except DEV_DB and PHOTOS is a secret set with
 *  `wrangler pages secret put` (production) or `.dev.vars` (local). */
export interface Env {
  /** OAuth 2.0 Web client id used by "Sign in with Google". */
  GOOGLE_CLIENT_ID?: string;
  /** The whole JSON key file of the service account, pasted as one secret. */
  GOOGLE_SERVICE_ACCOUNT?: string;
  /** Id of the spreadsheet that stores the app data. */
  SHEET_ID?: string;
  /** Random string, 32+ characters, signs the session cookie. */
  SESSION_SECRET?: string;
  /** Comma-separated e-mails that always get the Admin role. */
  ADMIN_EMAILS?: string;
  /** "1" enables the e-mail-only login, and only on localhost. */
  DEV_LOGIN?: string;
  /** Extra origins allowed to call the API with cookies (comma-separated). */
  APP_ORIGINS?: string;
  /** Local development storage (`wrangler pages dev --kv DEV_DB`). Never bound in production. */
  DEV_DB?: KVNamespace;
  /** R2 bucket for the photos PJ attach to slides (wrangler.toml). Uploads answer 503 without it. */
  PHOTOS?: R2Bucket;
  /** Web Push keys (P-256, base64url): the public one goes to browsers, the private one signs pushes.
   *  Without both, notifications are off and the app hides the switch. */
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  /** Contact for the push services, mailto: or https:. Defaults to the app's address. */
  VAPID_SUBJECT?: string;
}

export function adminEmails(env: Env): string[] {
  return (env.ADMIN_EMAILS ?? "")
    .split(/[,\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isLocalhost(url: string): boolean {
  const host = new URL(url).hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

export function devLoginEnabled(env: Env, url: string): boolean {
  return env.DEV_LOGIN === "1" && isLocalhost(url);
}

export function sheetsConfigured(env: Env): boolean {
  return !!(env.GOOGLE_SERVICE_ACCOUNT && env.SHEET_ID);
}
