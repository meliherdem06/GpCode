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

test("macOS never lists windows until Screen Recording and Accessibility are granted", async () => {
  const calls = [];
  let screen = "not-determined",
    trusted = false;
  const access = require("../../packages/workbench/window-access").windowAccess(
    {
      mac: true,
      systemPreferences: {
        getMediaAccessStatus: () => screen,
        isTrustedAccessibilityClient(prompt) {
          if (prompt) calls.push("prompt");
          return trusted;
        },
      },
      desktopCapturer: {
        getSources: async ({ thumbnailSize }) => {
          calls.push(thumbnailSize.width);
          return ["window"];
        },
      },
      requestScreen: () => calls.push("screen"),
      shell: { openExternal: async (url) => calls.push(url.split("?")[1]) },
    },
  );
  assert.equal(await access.sources(), null);
  assert.deepEqual(calls, []);
  access.request("screen");
  screen = "denied";
  access.request("screen");
  await access.open(true);
  access.request("accessibility");
  await access.open(false);
  assert.deepEqual(access.status(), { screen: false, accessibility: false });
  assert.equal(await access.sources(), null);
  screen = "granted";
  assert.equal(await access.sources(), null);
  trusted = true;
  assert.deepEqual(await access.sources(), ["window"]);
  assert.deepEqual(calls, [
    "screen",
    "screen",
    "Privacy_ScreenCapture",
    "prompt",
    "Privacy_Accessibility",
    0,
  ]);
  trusted = false;
  assert.equal(access.allowed(), false);
});

test("macOS insertion requires a fresh frame and bounded text", async (t) => {
  const broker = computerUse("/Helpers/GpComputerUse", async ({ action }) =>
    action === "inspect"
      ? { pid: -1, owner: "owner" }
      : { width: 5, height: 6, image: "abc", geometry: [0, 0, 5, 6] },
  );
  const { url, headers } = await broker.start();
  t.after(() => broker.stop());
  await broker.share(23, "Notes");
  const call = async (name, args) =>
    (
      await (
        await fetch(url, {
          method: "POST",
          headers: {
            authorization: headers[0].value,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            id: 1,
            jsonrpc: "2.0",
            method: "tools/call",
            params: { name, arguments: args },
          }),
        })
      ).json()
    ).result;
  const request = async (text) => ({
    frame: (await call("screenshot", {})).content[0].text
      .split(",")[0]
      .slice(6),
    x: 1,
    y: 1,
    text,
  });
  assert.ok((await call("type", await request("x".repeat(4001)))).isError);
  const args = await request("İstanbul");
  assert.equal((await call("type", args)).isError, undefined);
  assert.ok((await call("type", args)).isError);
});

test("only the permission sheet can prompt and both permissions are rechecked before selection", async () => {
  const { EventEmitter } = require("node:events");
  const {
    createChecklist,
  } = require("../../packages/workbench/permission-checklist");
  let panel,
    handler,
    selected = 0;
  class Sheet extends EventEmitter {
    constructor() {
      super();
      panel = this;
      this.webContents = Object.assign(new EventEmitter(), {
        mainFrame: {},
        setWindowOpenHandler() {},
      });
    }
    async loadFile() {}
    close() {
      this.emit("closed");
    }
  }
  const state = { screen: false, accessibility: false };
  const requests = [];
  createChecklist({
    win: { isDestroyed: () => false },
    BrowserWindow: Sheet,
    ipcMain: {
      handle: (_, fn) => (handler = fn),
      removeHandler: () => (handler = null),
    },
    access: {
      status: () => state,
      allowed: () => state.screen && state.accessibility,
      request: (key) => requests.push(key),
    },
    isTurkish: () => true,
    revoke() {},
    onSelect: () => selected++,
  })();
  const sender = panel.webContents;
  const invoke = (action) =>
    handler({ sender, senderFrame: sender.mainFrame }, action);
  await assert.rejects(handler({ sender, senderFrame: {} }, "screen"));
  assert.deepEqual(requests, []);
  await invoke("screen");
  assert.deepEqual(requests, ["screen"]);
  state.screen = true;
  await invoke("select");
  assert.equal(selected, 0);
  state.accessibility = true;
  assert.equal((await invoke("status")).tr, true);
  await invoke("select");
  assert.equal(selected, 1);
  assert.equal(handler, null);
});
