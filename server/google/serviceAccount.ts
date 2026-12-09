// OAuth access tokens for a Google service account, signed with Web Crypto (no Node libraries).

import { HttpError, b64Decode, b64urlEncode, utf8 } from "../util";

export interface ServiceAccount {
  client_email: string;
  private_key: string;
  private_key_id?: string;
  token_uri?: string;
  project_id?: string;
}

export const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

export function parseServiceAccount(json: string | undefined): ServiceAccount {
  if (!json) throw new HttpError(503, "GOOGLE_SERVICE_ACCOUNT belum diisi.");
  let parsed: Partial<ServiceAccount>;
  try {
    parsed = JSON.parse(json) as Partial<ServiceAccount>;
  } catch {
    throw new HttpError(503, "GOOGLE_SERVICE_ACCOUNT bukan JSON yang valid. Tempel seluruh isi file kunci JSON.");
  }
  if (!parsed.client_email || !parsed.private_key) {
    throw new HttpError(503, "GOOGLE_SERVICE_ACCOUNT tidak memuat client_email atau private_key.");
  }
  return parsed as ServiceAccount;
}

/** The service account's e-mail, shown to admins so they know who to share a spreadsheet with. */
export function serviceAccountEmail(json: string | undefined): string {
  if (!json) return "";
  try {
    return parseServiceAccount(json).client_email;
  } catch {
    return "";
  }
}

const keyCache = new Map<string, Promise<CryptoKey>>();

function importPrivateKey(pem: string): Promise<CryptoKey> {
  let key = keyCache.get(pem);
  if (!key) {
    const body = pem
      .replace(/\\n/g, "\n")
      .replace(/-----BEGIN [A-Z ]+-----/, "")
      .replace(/-----END [A-Z ]+-----/, "");
    key = crypto.subtle.importKey(
      "pkcs8",
      b64Decode(body),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"],
    );
    keyCache.set(pem, key);
  }
  return key;
}

let cached: { email: string; token: string; expiresAt: number } | null = null;

export async function getAccessToken(sa: ServiceAccount, scope = SHEETS_SCOPE): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.email === sa.client_email && cached.expiresAt - 120 > now) return cached.token;

  const header = b64urlEncode(JSON.stringify({ alg: "RS256", typ: "JWT", kid: sa.private_key_id }));
  const tokenUri = sa.token_uri || "https://oauth2.googleapis.com/token";
  const claims = b64urlEncode(
    JSON.stringify({ iss: sa.client_email, scope, aud: tokenUri, iat: now, exp: now + 3600 }),
  );
  let signature: ArrayBuffer;
  try {
    signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", await importPrivateKey(sa.private_key), utf8(`${header}.${claims}`));
  } catch {
    keyCache.delete(sa.private_key);
    throw new HttpError(503, "private_key di GOOGLE_SERVICE_ACCOUNT tidak bisa dibaca.");
  }
  const res = await fetch(tokenUri, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claims}.${b64urlEncode(signature)}`,
    }),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new HttpError(503, "Google menolak kunci service account. Buat kunci baru di Google Cloud Console.", {
      detail: detail.slice(0, 300),
    });
  }
  const data = (await res.json()) as { access_token: string; expires_in: number };
  cached = { email: sa.client_email, token: data.access_token, expiresAt: now + (data.expires_in || 3600) };
  return data.access_token;
}
