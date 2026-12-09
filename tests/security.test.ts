import { test } from "node:test";
import assert from "node:assert/strict";
import { sameOrigin } from "../lib/security";
test("same-origin checks preserve incoming host across Next internal URL normalization", () => {
  assert.ok(
    sameOrigin(
      new Request("http://localhost:3000/api/assets", {
        headers: { host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000" },
      }),
    ),
  );
  assert.ok(
    !sameOrigin(
      new Request("https://grafis.example/api/assets", {
        headers: { host: "grafis.example", origin: "https://attacker.example" },
      }),
    ),
  );
  assert.ok(!sameOrigin(new Request("https://grafis.example/api/assets")));
});
