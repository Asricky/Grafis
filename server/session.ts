// Stateless session cookie: base64url(payload).HMAC-SHA256. The user row is re-read on every request,
// so role changes and blocks take effect within the snapshot cache window.

import { HttpError, b64urlDecode, b64urlEncode, fromUtf8, hmacSign, hmacVerify } from "./util";

export const COOKIE = "dcm_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const REFRESH_AFTER = 60 * 60 * 24 * 7; // re-issue weekly

export interface SessionPayload {
  uid: string;
  iat: number;
  exp: number;
}

export function sessionSecret(secret: string | undefined): string {
  if (!secret || secret.length < 32) {
    throw new HttpError(503, "SESSION_SECRET belum diisi (minimal 32 karakter).");
  }
  return secret;
}

export async function createSession(secret: string, uid: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload = b64urlEncode(JSON.stringify({ uid, iat: now, exp: now + MAX_AGE } satisfies SessionPayload));
  return `${payload}.${await hmacSign(secret, payload)}`;
}

export async function readSession(secret: string, value: string | undefined): Promise<SessionPayload | null> {
  if (!value) return null;
  const [payload, sig] = value.split(".");
  if (!payload || !sig) return null;
  if (!(await hmacVerify(secret, payload, sig))) return null;
  try {
    const data = JSON.parse(fromUtf8(b64urlDecode(payload))) as SessionPayload;
    if (!data.uid || typeof data.exp !== "number" || data.exp < Date.now() / 1000) return null;
    return data;
  } catch {
    return null;
  }
}

export function needsRefresh(s: SessionPayload): boolean {
  return Date.now() / 1000 - s.iat > REFRESH_AFTER;
}

export function cookieHeader(value: string, secure: boolean): string {
  return [
    `${COOKIE}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${MAX_AGE}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export function clearCookieHeader(secure: boolean): string {
  return [`${COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0", secure ? "Secure" : ""].filter(Boolean).join("; ");
}
