// Verifies "Sign in with Google" ID tokens against Google's published keys.
// https://developers.google.com/identity/gsi/web/guides/verify-google-id-token

import { HttpError, b64urlDecode, fromUtf8, utf8 } from "../util";

const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";

interface Jwk {
  kid: string;
  n: string;
  e: string;
  kty: string;
  alg?: string;
}

let jwks: { keys: Jwk[]; expiresAt: number } | null = null;
const imported = new Map<string, Promise<CryptoKey>>();

async function loadKeys(force = false): Promise<Jwk[]> {
  if (!force && jwks && jwks.expiresAt > Date.now()) return jwks.keys;
  const res = await fetch(JWKS_URL);
  if (!res.ok) throw new HttpError(503, "Kunci Google tidak bisa diambil. Coba lagi.");
  const maxAge = Number(res.headers.get("cache-control")?.match(/max-age=(\d+)/)?.[1] ?? 3600);
  const body = (await res.json()) as { keys: Jwk[] };
  jwks = { keys: body.keys, expiresAt: Date.now() + Math.min(maxAge, 6 * 3600) * 1000 };
  return body.keys;
}

function importJwk(jwk: Jwk): Promise<CryptoKey> {
  let key = imported.get(jwk.kid);
  if (!key) {
    key = crypto.subtle.importKey(
      "jwk",
      { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    imported.set(jwk.kid, key);
  }
  return key;
}

export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string;
  picture: string;
  hd: string;
}

export async function verifyGoogleIdToken(token: string, clientId: string): Promise<GoogleIdentity> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new HttpError(401, "Token Google tidak valid.");
  const [h, p, s] = parts as [string, string, string];
  let header: { alg?: string; kid?: string };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(fromUtf8(b64urlDecode(h)));
    payload = JSON.parse(fromUtf8(b64urlDecode(p)));
  } catch {
    throw new HttpError(401, "Token Google tidak valid.");
  }
  if (header.alg !== "RS256" || !header.kid) throw new HttpError(401, "Token Google tidak valid.");

  let keys = await loadKeys();
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await loadKeys(true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) throw new HttpError(401, "Kunci token Google tidak dikenal.");

  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", await importJwk(jwk), b64urlDecode(s), utf8(`${h}.${p}`));
  if (!ok) throw new HttpError(401, "Tanda tangan token Google tidak cocok.");

  const now = Math.floor(Date.now() / 1000);
  const iss = String(payload.iss ?? "");
  if (iss !== "accounts.google.com" && iss !== "https://accounts.google.com") throw new HttpError(401, "Penerbit token salah.");
  const aud = payload.aud;
  if (aud !== clientId && !(Array.isArray(aud) && aud.includes(clientId))) throw new HttpError(401, "Token ini bukan untuk aplikasi ini.");
  if (typeof payload.exp !== "number" || payload.exp < now - 60) throw new HttpError(401, "Sesi Google kedaluwarsa. Masuk lagi.");
  if (payload.email_verified !== true && payload.email_verified !== "true") throw new HttpError(401, "E-mail Google belum terverifikasi.");
  const email = String(payload.email ?? "").toLowerCase();
  if (!email) throw new HttpError(401, "Token Google tidak memuat e-mail.");

  return {
    sub: String(payload.sub ?? ""),
    email,
    name: String(payload.name ?? "").slice(0, 80),
    picture: typeof payload.picture === "string" && payload.picture.startsWith("https://") ? payload.picture : "",
    hd: String(payload.hd ?? ""),
  };
}
