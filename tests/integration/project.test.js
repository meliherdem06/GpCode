const test = require("node:test"),
  assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Project } = require("../../packages/core/project");
const { Client } = require("../../packages/core/codex");
const { adapter } = require("../../packages/core/providers");
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-at-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
async function client(t, root, folder, id, reply) {
  const c = new Client(path.join(root, id), () => {}, undefined, folder, true, {
    name: id,
    models: async () => [{ id: "m1" }, { id: "m2" }],
    reply,
  });
  await c.ready;
  t.after(() => c.fail("end"));
  return c;
}
test("project history, account-specific models, consent and folder isolation", async (t) => {
  const dir = temp(t),
    folder = path.join(dir, "work");
  const p = new Project(dir, folder);
  const a = await client(t, dir, folder, "A", async () => "hello");
  let sent = 0;
  const b = await client(t, dir, folder, "B", async () => {
    sent++;
    return "ok";
  });
  p.attach(a);
  a.choose("m2");
  await a.send("test");
  a.thread = "private";
  a.switchChat(-1);
  await a.send("chat2");
  p.attach(b);
  assert.equal(b.state.model, "m1");
  assert.equal(b.state.messages[0].text, "chat2");
  assert.equal(b.state.index, 1);
  assert.equal(b.state.handoff, true);
  assert.equal(b.chats[0].thread, null);
  b.switchChat(0);
  await assert.rejects(b.send("cancel"), /paylaşılmadı/);
  assert.equal(sent, 0);
  p.attach(a);
  assert.equal(a.thread, "private");
  assert.equal(a.state.model, "m2");
  p.attach(b);
  b.confirmContext = () => true;
  await b.send("go");
  assert.equal(sent, 1);
  assert.equal(b.state.handoff, false);
  p.detach();
  const restarted = new Project(dir, folder);
  restarted.attach(a);
  assert.equal(a.thread, null);
  assert.equal(a.state.handoff, true);
  assert.deepEqual(
    a.state.messages.map((m) => m.text),
    ["test", "hello", "go", "ok"],
  );
  assert.equal(a.state.model, "m2");
  const c = await client(t, dir, "elsewhere", "A");
  assert.throws(() => restarted.attach(c), /uyuşmuyor/);
  new Project(dir, "elsewhere").attach(c);
  assert.equal(c.state.messages.length, 0);
});
test("returning to Codex imports text without tools, image data or another login's thread", async (t) => {
  const dir = temp(t),
    p = new Project(dir, dir);
  const a = await client(t, dir, dir, "A", async () => "yes");
  const b = await client(t, dir, dir, "B");
  p.attach(a);
  await a.send("request", "data:image/png;base64,AAAA");
  a.state.messages.push(
    { activity: true, text: "secret" },
    { error: true, text: "failed" },
  );
  a.thread = "a";
  p.attach(b);
  b.provider = null;
  b.confirmContext = () => true;
  const calls = [];
  b.rpc = async (method, data) => {
    calls.push([method, data]);
    return { thread: { id: "b" } };
  };
  await b.send("next");
  assert.deepEqual(
    calls.map((c) => c[0]),
    ["thread/start", "thread/inject_items", "turn/start"],
  );
  assert.equal(calls[1][1].threadId, "b");
  assert.deepEqual(
    calls[1][1].items.map((m) => m.content[0].text),
    ["request", "yes"],
  );
});
for (const type of ["claude", "gemini"])
  test(type + " model discovery, roles, image and error handling", async () => {
    const claude = type === "claude";
    const a = adapter(type, "test", async (url, opts) => {
      assert.equal(
        opts.headers[claude ? "x-api-key" : "x-goog-api-key"],
        "test",
      );
      assert.equal(opts.redirect, "error");
      if (!opts.body)
        return {
          ok: true,
          json: async () =>
            claude
              ? { data: [{ id: "claude-test" }] }
              : {
                  models: [
                    {
                      name: "models/gemini-test",
                      supportedGenerationMethods: ["generateContent"],
                    },
                    { name: "other" },
                  ],
                },
        };
      const body = JSON.parse(opts.body);
      const messages = body.messages || body.contents;
      assert.deepEqual(
        messages.map((x) => x.role),
        ["user", claude ? "assistant" : "model", "user"],
      );
      assert.ok(opts.body.includes("AA=="));
      assert.ok(!opts.body.includes("hidden"));
      return {
        ok: true,
        json: async () =>
          claude
            ? { content: [{ type: "text", text: "answer" }] }
            : { candidates: [{ content: { parts: [{ text: "answer" }] } }] },
      };
    });
    assert.deepEqual(
      (await a.models()).map((x) => x.id),
      [type + "-test"],
    );
    assert.equal(
      await a.reply(
        type + "-test",
        [
          { user: true, text: "a" },
          { activity: true, text: "hidden" },
          { text: "b" },
          { user: true, text: "c" },
        ],
        "data:image/png;base64,AA==",
      ),
      "answer",
    );
    await assert.rejects(
      adapter(type, "key", async () => ({ ok: false, status: 429 })).models(),
      /Kota/,
    );
  });
