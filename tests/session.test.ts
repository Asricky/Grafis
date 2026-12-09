import { describe, expect, it } from "vitest";
import { clearCookieHeader, cookieHeader, createSession, readSession, sessionSecret } from "../server/session";
import { b64urlDecode, b64urlEncode, fromUtf8, hmacSign } from "../server/util";

const SECRET = "test-secret-".padEnd(40, "x");

describe("session cookie", () => {
  it("round-trips a signed session", async () => {
    const token = await createSession(SECRET, "user-1");
    const s = await readSession(SECRET, token);
    expect(s?.uid).toBe("user-1");
    expect(s!.exp - s!.iat).toBe(60 * 60 * 24 * 30);
  });

  it("rejects tampering, other secrets and garbage", async () => {
    const token = await createSession(SECRET, "user-1");
    const [payload, sig] = token.split(".") as [string, string];
    const forged = b64urlEncode(fromUtf8(b64urlDecode(payload)).replace("user-1", "admin-1"));
    expect(await readSession(SECRET, `${forged}.${sig}`)).toBeNull();
    expect(await readSession(SECRET.replace("x", "y"), token)).toBeNull();
    expect(await readSession(SECRET, "nonsense")).toBeNull();
    expect(await readSession(SECRET, undefined)).toBeNull();
  });

  it("rejects expired sessions even with a valid signature", async () => {
    const payload = b64urlEncode(JSON.stringify({ uid: "user-1", iat: 1, exp: 2 }));
    expect(await readSession(SECRET, `${payload}.${await hmacSign(SECRET, payload)}`)).toBeNull();
  });

  it("needs a long secret", () => {
    expect(() => sessionSecret("short")).toThrow(/SESSION_SECRET/);
    expect(() => sessionSecret(undefined)).toThrow();
    expect(sessionSecret(SECRET)).toBe(SECRET);
  });

  it("sets a locked-down cookie", () => {
    const header = cookieHeader("abc", true);
    expect(header).toContain("dcm_session=abc");
    expect(header).toContain("HttpOnly");
    expect(header).toContain("SameSite=Lax");
    expect(header).toContain("Secure");
    expect(cookieHeader("abc", false)).not.toContain("Secure");
    expect(clearCookieHeader(true)).toContain("Max-Age=0");
  });
});
