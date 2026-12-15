const test = require("node:test");
const assert = require("node:assert/strict");
const { PassThrough } = require("node:stream");
const { EventEmitter } = require("node:events");
const { Client, windows } = require("../../packages/core/codex");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
test("quota windows use remaining percent and epoch milliseconds", () => {
  assert.deepEqual(
    windows({
      rateLimits: { primary: { usedPercent: 0 } },
      rateLimitsByLimitId: {
        a: {
          limitId: "a",
          primary: { usedPercent: 27, resetsAt: 123, windowDurationMins: 300 },
          secondary: { usedPercent: 100 },
        },
      },
    }).map((w) => [w.remaining, w.reset]),
    [
      [73, 123000],
      [0, null],
    ],
  );
  assert.deepEqual(windows({}), []);
});
test("independent profiles, model pagination, turn and quota refresh", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-test-"));
  let used = 10;
  const homes = [],
    turns = [];
  function launch(_, args, { env }) {
    homes.push(env.CODEX_HOME);
    const proc = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      kill() {},
    });
    proc.stdin.on("data", (chunk) => {
      const { method, id, params } = JSON.parse(chunk);
      if (id === undefined) return;
      let result = {};
      if (method === "account/read")
        result = { account: { email: "abc@example.com" } };
      if (method === "model/list")
        result = params.cursor
          ? { data: [{ model: "second" }] }
          : { data: [{ model: "first" }], nextCursor: "more" };
      if (method === "account/rateLimits/read")
        result = { rateLimits: { primary: { usedPercent: used } } };
      if (method === "thread/start") result = { thread: { id: "thread" } };
      if (method === "turn/start") turns.push(params);
      proc.stdout.write(JSON.stringify({ id, result }) + "\n");
    });
    return proc;
  }
  const clients = ["a", "b"].map(
    (id) => new Client(path.join(root, id), () => {}, launch),
  );
  t.after(() => {
    clients.forEach((c) => c.fail("done"));
    fs.rmSync(root, { recursive: true });
  });
  await Promise.all(clients.map((c) => c.ready));
  const [a, b] = clients;
  assert.notEqual(homes[0], homes[1]);
  assert.throws(() => a.choose("other"));
  a.choose("second");
  await a.send("Hi");
  assert.equal(turns[0].model, "second");
  assert.equal(b.state.model, "first");
  assert.equal(b.state.messages.length, 0);
  used = 75;
  a.event({
    method: "turn/completed",
    params: { threadId: "thread", turn: { status: "completed" } },
  });
  await new Promise((r) => setImmediate(r));
  assert.equal(a.state.limits[0].remaining, 25);
  assert.equal(b.state.limits[0].remaining, 90);
  a.switchChat(-1);
  assert.deepEqual(a.state.messages, []);
  assert.equal(a.thread, null);
  a.switchChat(0);
  assert.equal(a.thread, "thread");
  assert.equal(a.state.messages[0].text, "Hi");
  a.folder = root;
  a.state.writable = true;
  await a.send("image", "data:image/png;base64,AA==");
  assert.equal(turns[1].input[1].type, "image");
  assert.equal(turns[1].sandboxPolicy.type, "workspaceWrite");
  assert.equal(turns[0].sandboxPolicy.type, "readOnly");
});

test("ChatGPT sign-in reopens one browser flow, loads models and recovers from catalog errors", async () => {
  const c = Object.create(Client.prototype);
  c.state = {};
  c.notify = () => {};
  const opened = [],
    calls = [];
  let offline = true;
  c.rpc = async (method, params) => {
    calls.push(method);
    if (method === "account/login/start") {
      assert.equal(params.type, "chatgpt");
      return {
        loginId: "session",
        authUrl: "https://auth.openai.com/authorize",
      };
    }
    if (method === "account/read")
      return { account: { email: "demo@example.org" } };
    if (method === "model/list") {
      if (offline) throw Error("offline");
      return {
        data: [
          { model: "hidden", hidden: true },
          { model: "a" },
          { model: "b", isDefault: true },
        ],
      };
    }
    return {};
  };
  await c.login((url) => opened.push(url));
  await c.login((url) => opened.push(url));
  assert.equal(opened.length, 2);
  assert.deepEqual(calls, ["account/login/start"]);
  assert.equal(c.state.signingIn, true);
  c.event({
    method: "account/login/completed",
    params: { loginId: "session", success: true },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(c.state.connected, true);
  assert.equal(c.state.signingIn, false);
  assert.deepEqual(c.state.models, []);
  offline = false;
  await c.refresh();
  assert.equal(c.state.model, "b");
  assert.deepEqual(
    c.state.models.map((m) => m.label),
    ["a", "b"],
  );
  c.choose("a");
  assert.equal(c.state.model, "a");
});
test("sign-in only opens OpenAI and ignores cancelled callbacks", async () => {
  const c = Object.create(Client.prototype);
  c.state = {};
  c.notify = () => {};
  let opened = false,
    url = "https://auth.openai.com.example.org/";
  c.rpc = async () => ({ loginId: "one", authUrl: url });
  await c.login(() => {
    opened = true;
  });
  assert.equal(opened, false);
  url = "https://auth.openai.com/authorize";
  await c.login(() => {
    opened = true;
  });
  assert.ok(opened);
  await c.cancelLogin();
  c.event({
    method: "account/login/completed",
    params: { loginId: "one", success: true },
  });
  assert.equal(c.state.signingIn, false);
  assert.ok(!c.state.connected);
});
