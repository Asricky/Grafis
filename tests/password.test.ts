import { describe, expect, it } from "vitest";
import { clearAttempts, hashPassword, nameKey, recordAttempt, temporaryPassword, throttled, verifyPassword } from "../server/password";

describe("password hashing", () => {
  it("verifies the right password and nothing else", async () => {
    const stored = await hashPassword("sandi-uji-123");
    expect(stored).toMatch(/^pbkdf2-sha256\$100000\$[\w-]+\$[\w-]+$/);
    expect(await verifyPassword("sandi-uji-123", stored)).toBe(true);
    expect(await verifyPassword("sandi-uji-124", stored)).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("sama")).not.toBe(await hashPassword("sama"));
  });

  it("refuses missing or malformed hashes", async () => {
    expect(await verifyPassword("apa saja", undefined)).toBe(false);
    expect(await verifyPassword("apa saja", "bukan-hash")).toBe(false);
  });

  it("makes temporary passwords without look-alike characters", () => {
    const p = temporaryPassword();
    expect(p).toHaveLength(10);
    expect(p).not.toMatch(/[0O1lI]/);
  });
});

describe("names", () => {
  it("compares names without case or extra spaces", () => {
    expect(nameKey("  Pj   Sandi Uji ")).toBe(nameKey("pj sandi uji"));
    expect(nameKey("Ａｂ")).toBe(nameKey("ab"));
  });
});

describe("throttle", () => {
  it("blocks after the limit and clears on success", () => {
    const key = "test:throttle";
    for (let i = 0; i < 3; i++) recordAttempt(key);
    expect(throttled(key, 3)).toBe(true);
    expect(throttled(key, 4)).toBe(false);
    clearAttempts(key);
    expect(throttled(key, 1)).toBe(false);
  });
});
