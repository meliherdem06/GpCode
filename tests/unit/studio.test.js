const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { review, save } = require("../../packages/core/review");
const { rankAccounts } = require("../../packages/core/routing");
const tasks = require("../../packages/core/tasks");
const { Client } = require("../../packages/core/codex");
function fake() {
  const c = Object.create(Client.prototype);
  Object.assign(c, {
    state: {
      connected: true,
      model: "g",
      models: [{ id: "g" }],
      messages: [],
      titles: ["chat"],
      index: 0,
      jobs: [],
      queue: [],
      plan: false,
    },
    chats: [],
    restore: new Set(),
    calls: [],
    notify() {},
    quota() {},
    rpc: async function (op, d) {
      this.calls.push([op, d]);
      return { thread: { id: "thread-" + this.calls.length } };
    },
  });
  return c;
}
test("ranking prefers supported, fresh, idle, positive quota", () => {
  const sessions = {};
  for (const id of ["a", "b", "c", "d", "e"])
    sessions[id] = {
      connected: true,
      models: [{ id: "g" }],
      checked: 500000,
      limits: [{ remaining: 100 }],
    };
  sessions.a.checked = 1;
  sessions.b.busy = true;
  sessions.c.models = [];
  sessions.d.limits.push({ remaining: 2 });
  sessions.e.limits = [{ remaining: 20 }];
  const rows = rankAccounts(
    Object.keys(sessions).map((id) => ({ id })),
    sessions,
    "g",
    500000,
  );
  assert.deepEqual(
    rows.filter((r) => r.eligible).map((r) => r.p.id),
    ["e", "d"],
  );
});
test("transfer preserves source, creates a separate thread, skips tool activity", async () => {
  const a = fake(),
    b = fake();
  a.state.messages = [
    { user: true, text: "q" },
    { activity: true, text: "cmd" },
    { text: "a" },
  ];
  await tasks.transfer(a, b, "g");
  assert.equal(a.state.messages.length, 3);
  assert.equal(b.state.messages.length, 2);
  assert.equal(b.calls[1][0], "thread/inject_items");
  assert.deepEqual(
    b.calls[1][1].items.map((i) => i.role),
    ["user", "assistant"],
  );
  assert.equal(b.state.writable, false);
});
test("plan is read-only, queued work is ordered and stops on failure", async () => {
  const c = fake();
  c.state.plan = true;
  c.state.writable = true;
  c.folder = "/tmp";
  await c.send("one");
  assert.equal(c.calls[1][1].sandboxPolicy.type, "readOnly");
  assert.equal(c.calls[1][1].collaborationMode.mode, "plan");
  tasks.enqueue(c, "two");
  tasks.enqueue(c, "three");
  const done = (status) =>
    c.event({
      method: "turn/completed",
      params: { threadId: c.thread, turn: { status } },
    });
  done("completed");
  assert.equal(c.calls.at(-1)[1].input[0].text, "two");
  done("failed");
  assert.equal(c.state.paused, true);
  assert.equal(c.state.queue.length, 1);
});
test("workers handle interleaved responses in distinct read-only threads", async () => {
  const c = fake();
  await tasks.parallel(c, ["one", "two"]);
  const [a, b] = c.state.jobs;
  assert.notEqual(a.thread, b.thread);
  for (const job of [b, a])
    c.event({
      method: "item/agentMessage/delta",
      params: { threadId: job.thread, delta: job.prompt },
    });
  assert.equal(a.text, "one");
  assert.equal(b.text, "two");
  assert.equal(c.state.messages.length, 0);
});
test("review stages and reverts individual lines safely in a real repository", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-stage-"));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const cwd = fs.realpathSync(dir);
  const git = (...args) =>
    require("node:child_process").execFileSync("git", args, {
      cwd,
      encoding: "utf8",
    });
  git("init", "-q");
  const name = "a b.txt",
    f = path.join(cwd, name);
  fs.writeFileSync(f, "first\n");
  git("add", name);
  const changed = "first\nsecond\nthird\n";
  save(cwd, name, "first\n", changed);
  const first = review(cwd, name);
  review(cwd, name, "stage", [1], first.version);
  assert.equal(git("show", ":" + name), "first\nsecond\n");
  assert.throws(() => review(cwd, name, "undo", [2], first.version));
  const next = review(cwd, name);
  review(cwd, name, "undo", [2], next.version);
  assert.equal(fs.readFileSync(f, "utf8"), "first\nsecond\n");
  assert.throws(() => save(cwd, name, changed, "stale"));
});
test("preview accepts local development sites and rejects file and script addresses", () => {
  const { safeAddress } = require("../../apps/desktop/desktop");
  assert.equal(safeAddress("http://localhost:3000"), "http://localhost:3000/");
  for (const uri of [
    "file:///etc/hosts",
    "javascript:alert(1)",
    "data:text/html,hello",
  ])
    assert.throws(() => safeAddress(uri));
});
test("only authorized physical Android devices are listed and cannot be shut down", async () => {
  const { discover, control } = require("../../packages/core/devices");
  const { devices } = await discover(async (_, args) =>
    args[0] === "devices" ? "HTC123 device\nUNAUTHORIZED unauthorized\n" : "",
  );
  assert.equal(devices.length, 1);
  assert.equal(devices[0].physical, true);
  await assert.rejects(control(devices[0], "shutdown"));
});
