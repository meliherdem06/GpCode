const test = require("node:test"),
  assert = require("node:assert/strict");
const { adapter, send } = require("../../packages/core/providers"),
  { Client } = require("../../packages/core/codex");
const { readReply } = require("../../packages/core/stream");
const frame = (o) => "data: " + JSON.stringify(o) + "\r\n\r\n";
for (const type of ["claude", "gemini"])
  test(
    type +
      " shows incomplete UTF-8 stream before finish and skips private blocks",
    async () => {
      const claude = type === "claude";
      let feed, first;
      const seen = new Promise((r) => (first = r));
      const provider = adapter(type, "key", async (url, options) => {
        if (claude) assert.equal(JSON.parse(options.body).stream, true);
        else assert.match(url, /:streamGenerateContent\?alt=sse/);
        return new Response(
          new ReadableStream({
            start(c) {
              feed = c;
            },
          }),
          { headers: { "content-type": "text/event-stream; charset=utf-8" } },
        );
      });
      const c = Object.create(Client.prototype);
      Object.assign(c, {
        provider,
        state: {
          models: [{ id: "m" }],
          model: "m",
          messages: [],
          index: 0,
          titles: [],
        },
        notify(s) {
          if (s.progress === "Yazılıyor…") first(s.messages.at(-1).text);
        },
      });
      const pending = send(c, "merhaba");
      assert.equal(c.state.progress, "Düşünülüyor…");
      function part(text, thought = false) {
        const obj = claude
          ? {
              type: "content_block_delta",
              delta: { type: thought ? "thinking_delta" : "text_delta", text },
            }
          : { candidates: [{ content: { parts: [{ text, thought }] } }] };
        for (const byte of Buffer.from(frame(obj)))
          feed.enqueue(Uint8Array.of(byte));
      }
      part("private", true);
      part("İlk 🌍");
      assert.equal(await seen, "İlk 🌍");
      assert.ok(c.state.busy);
      part(" bölüm");
      feed.enqueue(
        Buffer.from(
          frame(
            claude
              ? { type: "message_stop" }
              : { candidates: [{ finishReason: "STOP" }] },
          ),
        ),
      );
      feed.close();
      await pending;
      assert.equal(c.state.messages.length, 2);
      assert.equal(c.state.messages[1].text, "İlk 🌍 bölüm");
      assert.equal(c.state.progress, null);
    },
  );
test("an unfinished event stream reports interruption", async () => {
  const body = new Response(frame({ type: "ping" })).body;
  await assert.rejects(
    readReply(body, true, () => {}),
    /kesildi/,
  );
});
test("stop preserves partial text and clears progress", async () => {
  const c = Object.create(Client.prototype);
  Object.assign(c, {
    state: { model: "m", models: [], messages: [], titles: [], index: 0 },
    notify() {},
    provider: {
      name: "Claude",
      reply: async (m, list, img, signal, effort, delta) => {
        delta("başladı");
        c.controller.abort();
        delta("stale");
        signal.throwIfAborted();
      },
    },
  });
  await send(c, "go");
  assert.deepEqual(
    c.state.messages.map((x) => x.text),
    ["go", "başladı", "Yanıt durduruldu"],
  );
  assert.equal(c.state.progress, null);
});
test("Codex reports work and reconciles plan and message deltas by id", () => {
  const c = Object.create(Client.prototype);
  Object.assign(c, {
    state: { queue: [], messages: [], jobs: [] },
    thread: "t",
    notify() {},
    quota() {},
  });
  c.update({ busy: true });
  const emit = (method, params) =>
    c.event({ method, params: { threadId: "t", ...params } });
  emit("item/started", {
    item: { type: "commandExecution", command: "npm test" },
  });
  assert.match(c.state.progress, /Komut.*npm test/);
  emit("item/started", {
    item: { type: "fileChange", changes: [{ path: "ui.js" }] },
  });
  assert.match(c.state.progress, /ui.js/);
  for (const type of ["plan", "agentMessage"]) {
    emit("item/" + type + "/delta", { itemId: type, delta: "ilk" });
    assert.equal(c.state.messages.at(-1).text, "ilk");
    emit("item/" + type + "/delta", { itemId: type, delta: " ek" });
    assert.equal(c.state.messages.at(-1).text, "ilk ek");
    emit("item/completed", { item: { type, id: type, text: "son" } });
  }
  emit("turn/completed", { turn: { status: "completed" } });
  assert.deepEqual(
    c.state.messages.map((m) => m.text),
    ["son", "son"],
  );
  assert.equal(c.state.progress, null);
});
