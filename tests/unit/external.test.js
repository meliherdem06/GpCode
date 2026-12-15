const test = require("node:test");
const assert = require("node:assert/strict");
const {
  trustedFrame,
  openWebLink,
} = require("../../packages/workbench/external");

test("only the local workbench main frame may open system links", () => {
  const origin = "http://127.0.0.1:3421";
  const frame = { url: origin + "/session" };
  const web = { mainFrame: frame };
  const event = { sender: web, senderFrame: frame };
  assert.equal(trustedFrame(event, web, origin), true);
  assert.equal(
    trustedFrame({ ...event, senderFrame: { ...frame } }, web, origin),
    false,
  );
  assert.equal(trustedFrame(event, web, origin + "1"), false);
  assert.equal(trustedFrame(event, web, undefined), false);
});

test("unsafe or failed browser requests never report success", async () => {
  const calls = [];
  const shell = { openExternal: async (url) => calls.push(url) };
  for (const url of [
    "",
    null,
    "about:blank",
    "javascript:alert(1)",
    "file:///C:/app",
    "http://localhost.fake:8000/",
    "https://user@fake.test/",
    "https://x.test/\n",
  ]) {
    assert.equal(await openWebLink(shell, url), false);
  }
  assert.deepEqual(calls, []);
  assert.equal(await openWebLink(shell, "http://127.0.0.1:1234/auth"), true);
  assert.equal(
    await openWebLink(
      {
        openExternal: async () => {
          throw Error("OS");
        },
      },
      "https://claude.ai/",
    ),
    false,
  );
});
