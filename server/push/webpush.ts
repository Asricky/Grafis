// Web Push on WebCrypto alone: a VAPID-signed request (RFC 8292) carrying a payload encrypted with
// aes128gcm (RFC 8291 over RFC 8188). Workers have no Node crypto, so no npm web-push.

const enc = new TextEncoder();

export function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToB64url(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export interface VapidKeys {
  /** Uncompressed P-256 point, base64url (65 bytes). Also what browsers subscribe with. */
  publicKey: string;
  /** The private scalar d, base64url (32 bytes). */
  privateKey: string;
  /** mailto: or https: contact the push services can reach. */
  subject: string;
}

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

let signer: { id: string; key: CryptoKey } | null = null;

async function signingKey(keys: VapidKeys): Promise<CryptoKey> {
  if (signer?.id === keys.privateKey) return signer.key;
  const pub = b64urlToBytes(keys.publicKey);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error("VAPID public key is not an uncompressed P-256 point.");
  const jwk: JsonWebKey = { kty: "EC", crv: "P-256", x: bytesToB64url(pub.subarray(1, 33)), y: bytesToB64url(pub.subarray(33)), d: keys.privateKey, ext: false };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  signer = { id: keys.privateKey, key };
  return key;
}

const tokens = new Map<string, { token: string; exp: number }>();

/** The Authorization header for one push service. A token lasts 12 hours and is reused for 11. */
export async function vapidAuthorization(endpoint: string, keys: VapidKeys, now = Date.now()): Promise<string> {
  const aud = new URL(endpoint).origin;
  const cacheKey = `${aud}|${keys.publicKey}|${keys.subject}`;
  const hit = tokens.get(cacheKey);
  let token = hit && hit.exp * 1000 - now > 60 * 60_000 ? hit.token : "";
  if (!token) {
    const exp = Math.floor(now / 1000) + 12 * 3600;
    const head = bytesToB64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
    const body = bytesToB64url(enc.encode(JSON.stringify({ aud, exp, sub: keys.subject })));
    // WebCrypto's ECDSA signature is already the raw r || s that JWS wants.
    const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await signingKey(keys), enc.encode(`${head}.${body}`)));
    token = `${head}.${body}.${bytesToB64url(sig)}`;
    tokens.set(cacheKey, { token, exp });
  }
  return `vapid t=${token}, k=${keys.publicKey}`;
}

export async function hkdf(salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, length: number): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}

/** Whether a browser's keys can be encrypted to: a real P-256 point and a 16-byte secret. */
export async function validPushKeys(keys: Pick<PushTarget, "p256dh" | "auth">): Promise<boolean> {
  try {
    const point = b64urlToBytes(keys.p256dh);
    if (point.length !== 65 || point[0] !== 4 || b64urlToBytes(keys.auth).length !== 16) return false;
    await crypto.subtle.importKey("raw", point, { name: "ECDH", namedCurve: "P-256" }, false, []);
    return true;
  } catch {
    return false;
  }
}

const RECORD_SIZE = 4096;

/**
 * Encrypts a payload for one subscription: a single aes128gcm record. `local` and `salt` are only
 * passed by tests; each real message gets a fresh key pair and salt.
 */
export async function encryptPayload(
  target: Pick<PushTarget, "p256dh" | "auth">,
  plaintext: Uint8Array,
  local?: CryptoKeyPair,
  salt: Uint8Array<ArrayBuffer> = crypto.getRandomValues(new Uint8Array(16)),
): Promise<Uint8Array<ArrayBuffer>> {
  const uaPublic = b64urlToBytes(target.p256dh);
  const authSecret = b64urlToBytes(target.auth);
  const pair = local ?? ((await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair);
  const asPublic = new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  // The spec's member is `public`; the Workers typings spell it `$public`, the runtime reads `public`.
  const ecdh = { name: "ECDH", public: uaKey } as unknown as Parameters<typeof crypto.subtle.deriveBits>[0];
  const shared = new Uint8Array(await crypto.subtle.deriveBits(ecdh, pair.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  // 0x02 marks the last (and only) record.
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(plaintext, new Uint8Array([2]))));
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, RECORD_SIZE);
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, sealed);
}

/**
 * Push services the app sends to. Anything else is refused at subscribe time, so a made-up
 * endpoint can't turn the server into a way to POST at other sites.
 */
export function isPushEndpoint(endpoint: string): boolean {
  let u: URL;
  try {
    u = new URL(endpoint);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return false;
  const h = u.hostname;
  return (
    h === "fcm.googleapis.com" ||
    h === "web.push.apple.com" ||
    h.endsWith(".push.apple.com") ||
    h.endsWith(".notify.windows.com") ||
    h === "updates.push.services.mozilla.com" ||
    h.endsWith(".push.services.mozilla.com")
  );
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** Sends one notification and returns the push service's status: 404 and 410 mean the device is gone. */
export async function sendPush(target: PushTarget, payload: PushPayload, keys: VapidKeys, urgency: "normal" | "high" = "normal"): Promise<number> {
  const body = await encryptPayload(target, enc.encode(JSON.stringify(payload)));
  const res = await fetch(target.endpoint, {
    method: "POST",
    headers: {
      authorization: await vapidAuthorization(target.endpoint, keys),
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      ttl: String(24 * 3600),
      urgency,
    },
    body,
  });
  // The body is not needed; release the connection.
  await res.body?.cancel().catch(() => undefined);
  return res.status;
}
