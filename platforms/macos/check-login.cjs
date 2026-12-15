// Exercise the packaged app-server without a user account or a browser.
const { Client } = require("../../packages/core/codex");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const home = fs.mkdtempSync(
  path.join(require("node:os").tmpdir(), "gpcode-check-"),
);
const c = new Client(home, () => {});
(async () => {
  try {
    await c.ready;
    assert.equal(c.state.connected, false);
    let origin;
    await c.login((url) => {
      origin = new URL(url).origin;
    });
    assert.equal(origin, "https://auth.openai.com");
    assert.ok(c.loginId);
    await c.cancelLogin();
  } finally {
    c.fail("done");
    fs.rmSync(home, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
