const assert = require("node:assert/strict");
const { test } = require("node:test");
const { computerUse } = require("../../packages/workbench/computer-use");

test("MCP can control only the shared window from a fresh screenshot", async (t) => {
  const requests = [];
  const broker = computerUse(null, async (request) => {
    requests.push(request);
    if (request.action === "inspect") return { pid: 42, owner: "42:1" };
    if (request.action === "screenshot")
      return {
        image: "aW1hZ2U=",
        width: 100,
        height: 50,
        geometry: [50, 50, 100, 50],
      };
    return {};
  });
  const { url, headers } = await broker.start();
  t.after(() => broker.stop());
  const authorization = headers[0].value;
  const request = (method, params, requestHeaders = { authorization }) =>
    fetch(url, {
      method: "POST",
      headers: { ...requestHeaders, "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
  const result = async (method, params) =>
    (await (await request(method, params)).json()).result;
  const call = (name, args) => result("tools/call", { name, arguments: args });

  assert.equal((await request("tools/list", {}, {})).status, 401);
  assert.equal(
    (
      await request(
        "tools/list",
        {},
        { authorization, origin: "https://example.com" },
      )
    ).status,
    403,
  );
  assert.equal(
    (await result("initialize", { protocolVersion: "2025-06-18" }))
      .protocolVersion,
    "2025-06-18",
  );
  assert.deepEqual(
    (await result("tools/list")).tools.map(({ name }) => name),
    ["screenshot", "click", "fill"],
  );
  assert.equal((await call("screenshot", {})).isError, true);
  assert.deepEqual(requests, []);

  await broker.share(31, "TextEdit");
  assert.equal(
    (await call("click", { frame: "missing", x: 1, y: 1 })).isError,
    true,
  );
  assert.equal((await call("screenshot", { window: 32 })).isError, true);
  const screenshot = await call("screenshot", {});
  assert.equal(screenshot.content[1].mimeType, "image/png");
  const frame = screenshot.content[0].text.split(",")[0].slice("Frame ".length);
  const fill = await call("fill", { frame, x: 25, y: 10, text: "Example" });
  assert.equal(fill.isError, undefined);
  assert.deepEqual(requests.at(-1), {
    action: "fill",
    window: 31,
    owner: "42:1",
    geometry: [50, 50, 100, 50],
    x: 0.255,
    y: 0.21,
    text: "Example",
  });
  assert.equal((await call("click", { frame, x: 25, y: 10 })).isError, true);
  broker.revoke();
  assert.equal((await call("screenshot", {})).isError, true);
  assert.equal(requests.length, 3);
});

test("revoking access cancels an in-flight capture and drops its result", async (t) => {
  let captured;
  const pending = new Promise((resolve) => {
    captured = resolve;
  });
  const broker = computerUse(null, async ({ action }, signal) => {
    if (action === "inspect") return { pid: 42, owner: "42:1" };
    captured(signal);
    await new Promise((resolve) =>
      signal.addEventListener("abort", resolve, { once: true }),
    );
    return {
      image: "aW1hZ2U=",
      width: 10,
      height: 10,
      geometry: [0, 0, 10, 10],
    };
  });
  const { url, headers } = await broker.start();
  t.after(() => broker.stop());
  await broker.share(31, "TextEdit");
  const response = fetch(url, {
    method: "POST",
    headers: {
      authorization: headers[0].value,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "screenshot" },
    }),
  });
  const signal = await pending;
  broker.revoke();
  assert.equal(signal.aborted, true);
  const { result } = await (await response).json();
  assert.equal(result.isError, true);
  assert.equal(
    result.content.some(({ type }) => type === "image"),
    false,
  );
});
