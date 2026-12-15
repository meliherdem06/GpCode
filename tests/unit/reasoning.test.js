const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { Client } = require("../../packages/core/codex"),
  { Project, context } = require("../../packages/core/project"),
  { current, select } = require("../../packages/core/reasoning"),
  { compact } = require("../../packages/core/compact"),
  { adapter } = require("../../packages/core/providers");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-effort-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return {
    root,
    async client(name) {
      const c = new Client(
        path.join(root, name),
        () => {},
        undefined,
        undefined,
        true,
        {
          name,
          models: async () => [{ id: "m", efforts: ["low", "high"] }],
          reply: async () => "answer",
        },
      );
      await c.ready;
      return c;
    },
  };
}
test("folderless chat, separate preferences and consent before compaction", async (t) => {
  const { root, client } = setup(t),
    p = new Project(root),
    a = await client("a"),
    b = await client("b");
  p.attach(a);
  select(a, "high");
  assert.throws(() => select(a, "max"));
  await a.send("original ".repeat(40));
  p.attach(b);
  assert.equal(current(b.state), null);
  assert.equal(b.state.messages.length, 2);
  await assert.rejects(compact(b), /paylaşılmadı/);
  b.confirmContext = () => true;
  select(b, "low");
  b.provider.reply = async () => {
    throw Error("offline");
  };
  await assert.rejects(compact(b), /offline/);
  assert.equal(b.state.busy, false);
  assert.equal(b.state.messages.length, 2);
  b.provider.reply = async (m, ms, img, signal, effort) => {
    assert.equal(effort, "low");
    return "short";
  };
  await compact(b);
  p.detach();
  new Project(root).attach(a);
  assert.equal(current(a.state), "high");
  assert.equal(a.state.messages.length, 3);
  assert.deepEqual(context(a.state.messages), [
    { role: "user", text: "Önceki konuşmanın özeti:\nshort" },
  ]);
});
test("Codex catalog, isolated summary and next turn use selected effort and shortened history", async (t) => {
  const { root, client } = setup(t),
    c = await client("a");
  new Project(root).attach(c);
  await c.send("original ".repeat(40));
  c.thread = "old";
  c.provider = null;
  const calls = [];
  c.rpc = async (method, d) => {
    calls.push([method, d]);
    if (method === "model/list")
      return {
        data: [
          {
            model: "m",
            supportedReasoningEfforts: [
              { reasoningEffort: "low" },
              { reasoningEffort: "high" },
            ],
            defaultReasoningEffort: "low",
          },
        ],
      };
    if (method === "thread/start")
      return { thread: { id: d.ephemeral ? "summary" : "fresh" } };
    if (method === "turn/start" && d.threadId === "summary") {
      c.event({
        method: "item/completed",
        params: {
          threadId: "summary",
          item: { type: "agentMessage", text: "short" },
        },
      });
      c.event({
        method: "turn/completed",
        params: { threadId: "summary", turn: { status: "completed" } },
      });
    }
    return {};
  };
  await c.catalog();
  assert.equal(current(c.state), "low");
  select(c, "high");
  await compact(c);
  assert.equal(c.thread, null);
  await c.send("next");
  const injected = JSON.stringify(
    calls.find(([m]) => m === "thread/inject_items"),
  );
  assert.match(injected, /short/);
  assert.doesNotMatch(injected, /original/);
  const last = calls.at(-1)[1];
  assert.equal(last.effort, "high");
  assert.equal(last.collaborationMode.settings.reasoning_effort, "high");
});
for (const name of ["claude", "gemini"])
  test(name + " passes effort to provider", async () => {
    let body;
    const a = adapter(name, "test", async (url, opts) => {
      if (opts.body) body = JSON.parse(opts.body);
      return {
        ok: true,
        json: async () => ({
          data: [
            {
              id: "claude-test",
              capabilities: {
                effort: { supported: true, high: { supported: true } },
              },
            },
          ],
          models: [
            {
              name: "models/gemini-3-flash-preview",
              supportedGenerationMethods: ["generateContent"],
            },
          ],
          content: [{ type: "text", text: "ok" }],
          candidates: [{ content: { parts: [{ text: "ok" }] } }],
        }),
      };
    });
    const [m] = await a.models();
    assert.ok(m.efforts.includes("high"));
    await a.reply(m.id, [{ user: true, text: "hi" }], null, undefined, "high");
    if (name === "claude") assert.equal(body.output_config.effort, "high");
    else
      assert.equal(body.generationConfig.thinkingConfig.thinkingLevel, "HIGH");
  });
