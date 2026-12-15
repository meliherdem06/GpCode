const test = require("node:test"),
  assert = require("node:assert/strict"),
  https = require("node:https");
const { serve } = require("../../packages/core/remote");
const { execute, respond } = require("../../packages/core/agent-device");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { PassThrough } = require("node:stream"),
  { EventEmitter } = require("node:events");
const { Client } = require("../../packages/core/codex");
test("HTTPS pairing requires approval, rejects reuse and cross-origin access, limits remote commands", async (t) => {
  const state = { connected: true, titles: ["A"], messages: [], index: 0 };
  const client = {
    identity: "A",
    state,
    send: async (text) => state.messages.push({ text }),
  };
  let approved = false;
  const server = await serve("127.0.0.1", client, () => approved);
  t.after(() => server.close());
  const { origin, hash } = new URL(server.url);
  const post = (route, token, body = {}, source = origin) =>
    new Promise((resolve, reject) => {
      const req = https.request(
        origin + route,
        {
          method: "POST",
          rejectUnauthorized: false,
          headers: { Origin: source, Authorization: "Bearer " + token },
        },
        (res) => {
          let data = "";
          res.on("data", (s) => (data += s));
          res.on("end", () =>
            resolve({ code: res.statusCode, data: JSON.parse(data) }),
          );
        },
      );
      req.on("error", reject);
      req.end(JSON.stringify(body));
    });
  const pair = () => post("/pair", hash.slice(1));
  assert.equal((await pair()).code, 403);
  approved = true;
  const {
    data: { session },
  } = await pair();
  assert.ok(session);
  assert.equal((await pair()).code, 403);
  assert.equal(
    (await post("/api", session, { op: "state" }, "https://example.org")).code,
    403,
  );
  assert.equal((await post("/api", "other", { op: "state" })).code, 403);
  const send = () =>
    post("/api", session, { op: "send", text: "test", index: 0 });
  assert.equal((await send()).code, 200);
  state.writable = true;
  assert.equal((await send()).code, 409);
  state.writable = false;
  state.device = "iOS";
  assert.equal((await send()).code, 409);
  assert.equal(state.messages.length, 1);
  client.identity = "B";
  assert.equal((await send()).code, 403);
});
test("device calls only for authorized turn, validated tap and swipe", async () => {
  const calls = [];
  const android = { kind: "android", on: true };
  const ios = { kind: "ios", id: "ios-id", on: true };
  const collect = (...args) => calls.push(args);
  await execute(android, { action: "tap", points: [12, 34] }, collect);
  assert.equal(calls[0][1], "gesture");
  await execute(ios, { action: "swipe", points: [1, 2, 3, 4] }, null, collect);
  assert.deepEqual(calls[1], [ios, "swipe", [1, 2, 3, 4]]);
  await assert.rejects(
    execute(android, { action: "tap", points: [0, -1] }, collect),
  );
  await assert.rejects(execute(android, { action: "shutdown" }, collect));
  await respond(
    {
      device: android,
      thread: "A",
      turn: "one",
      state: { busy: true },
      write: collect,
    },
    { params: { tool: "gpcode_device", threadId: "A", turnId: "two" } },
  );
  assert.equal(calls.at(-1)[0].result.success, false);
});
test("desktop restores the right project and resumes its Codex thread", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-history-"));
  let account = "A";
  const calls = [],
    clients = [];
  t.after(() => {
    for (const c of clients) c.fail("done");
    fs.rmSync(dir, { recursive: true });
  });
  function launch() {
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      kill() {},
    });
    child.stdin.on("data", (buf) => {
      const { id, method, params } = JSON.parse(buf);
      if (id === undefined) return;
      calls.push([method, params]);
      const result =
        {
          "account/read": { account: { email: account } },
          "model/list": { data: [{ model: "m" }] },
          "thread/start": { thread: { id: "thread1" } },
        }[method] || {};
      child.stdout.write(JSON.stringify({ id, result }) + "\n");
    });
    return child;
  }
  async function open(folder) {
    const c = new Client(dir, () => {}, launch, folder, true);
    clients.push(c);
    await c.ready;
    return c;
  }
  const a = await open("one");
  await a.send("hello");
  a.event({
    method: "turn/completed",
    params: { threadId: "thread1", turn: { status: "completed" } },
  });
  a.switchChat(-1);
  a.fail("exit");
  assert.equal((await open("two")).state.messages.length, 0);
  account = "B";
  assert.equal((await open("one")).state.messages.length, 0);
  account = "A";
  const next = await open("one");
  assert.equal(next.state.index, 1);
  next.switchChat(0);
  assert.equal(next.state.messages[0].text, "hello");
  await next.send("again");
  assert.equal(
    calls.find((c) => c[0] === "thread/resume")[1].threadId,
    "thread1",
  );
});
