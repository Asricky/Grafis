import { describe, expect, it } from "vitest";
import { limiter } from "../server/limits";
import { hashPassword, nameKey, temporaryPassword, verifyPassword } from "../server/password";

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

describe("limiter", () => {
  it("blocks after the limit and clears on success", async () => {
    const lim = limiter(null);
    const key = "test:limit";
    for (let i = 0; i < 3; i++) await lim.hit(key, 60_000);
    expect(await lim.over(key, 3)).toBe(true);
    expect(await lim.over(key, 4)).toBe(false);
    await lim.clear(key);
    expect(await lim.over(key, 1)).toBe(false);
  });

  it("forgets a count once its window has passed", async () => {
    const lim = limiter(null);
    await lim.hit("test:short", -1);
    expect(await lim.over("test:short", 1)).toBe(false);
  });
});
