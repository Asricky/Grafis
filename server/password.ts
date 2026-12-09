// Password hashing with PBKDF2-SHA256 from WebCrypto, the one key-stretching function Workers
// offer. Workers cap PBKDF2 at 100,000 iterations, so that is the cost. Stored form:
// pbkdf2-sha256$<iterations>$<salt b64url>$<hash b64url>.

import { b64urlDecode, b64urlEncode, utf8 } from "./util";

const ITERATIONS = 100_000;
const PREFIX = "pbkdf2-sha256";

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", utf8(password.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, ITERATIONS);
  return `${PREFIX}$${ITERATIONS}$${b64urlEncode(salt)}$${b64urlEncode(hash)}`;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

/** A hash of a random password, verified against when the name is unknown so both paths cost the same. */
let decoy: Promise<string> | null = null;

export async function verifyPassword(password: string, stored: string | undefined): Promise<boolean> {
  if (!stored) {
    decoy ??= hashPassword(b64urlEncode(crypto.getRandomValues(new Uint8Array(12))));
    await verifyPassword(password, await decoy);
    return false;
  }
  const [prefix, iter, salt, hash] = stored.split("$");
  const iterations = Number(iter);
  if (prefix !== PREFIX || !salt || !hash || !Number.isInteger(iterations) || iterations < 1 || iterations > ITERATIONS) return false;
  try {
    return sameBytes(await derive(password, b64urlDecode(salt), iterations), b64urlDecode(hash));
  } catch {
    return false;
  }
}

/** A readable one-time password for an admin to pass on: no 0/O, 1/l/I. */
export function temporaryPassword(length = 10): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** Names are the sign-in id: compare them without case, extra spaces or width variants. */
export function nameKey(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

// ---------------------------------------------------------------------------
// Throttle. Per isolate, so it slows guessing down without promising a hard limit.

const failures = new Map<string, { count: number; until: number }>();
const WINDOW_MS = 15 * 60_000;

export function throttled(key: string, max: number): boolean {
  const hit = failures.get(key);
  if (!hit) return false;
  if (Date.now() > hit.until) {
    failures.delete(key);
    return false;
  }
  return hit.count >= max;
}

export function recordAttempt(key: string): void {
  const hit = failures.get(key);
  if (!hit || Date.now() > hit.until) failures.set(key, { count: 1, until: Date.now() + WINDOW_MS });
  else hit.count++;
  if (failures.size > 5000) {
    const now = Date.now();
    for (const [k, v] of failures) if (now > v.until) failures.delete(k);
  }
}

export function clearAttempts(key: string): void {
  failures.delete(key);
}
