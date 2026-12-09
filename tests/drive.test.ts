import { test } from "node:test";
import assert from "node:assert/strict";
import { ManualDriveProvider } from "../lib/integrations/drive";
test("manual Drive never fabricates provider verification or successful archive", async () => {
  const p = new ManualDriveProvider();
  assert.equal((await p.checkConnection()).state, "needs_action");
  assert.equal((await p.archiveAsset()).state, "needs_action");
  assert.equal(
    (await p.inspectAsset("https://drive.google.com/file/d/synthetic/view"))
      .state,
    "unsupported",
  );
  assert.equal(
    (await p.inspectAsset("https://evil.test/file/d/x")).state,
    "failed",
  );
  assert.equal((await p.ensureApprovedAccess()).state, "unsupported");
});
