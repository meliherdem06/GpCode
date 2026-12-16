const { test } = require("node:test");
const assert = require("node:assert/strict");
const { pluginStore, normalize } = require("../../packages/workbench/plugins");

const id = "example@openai-api-curated";
const cx = { pluginId: id, installPolicy: "AVAILABLE" };
const cc = "example@claude-plugins-official";

test("plugin panel accepts only provider-reported marketplace ids and available policies", () => {
  const data = {
    installed: [],
    available: [
      cx,
      { ...cx, pluginId: "--flag@openai-curated" },
      {
        ...cx,
        pluginId: "other@openai-curated",
        installPolicy: "NOT_AVAILABLE",
      },
      { ...cx, pluginId: "untrusted@external" },
      { ...cx, pluginId: "../bad@openai-curated" },
    ],
  };
  assert.deepEqual(
    normalize("codex", data, false).map((i) => i.id),
    [id],
  );
  assert.deepEqual(
    normalize(
      "claude",
      { available: [{ pluginId: cc }], installed: [] },
      false,
    ),
    [],
  );
});

test("Codex add and remove re-read actual profile state before reporting success", async () => {
  let installed = false;
  const calls = [];
  const request = pluginStore({
    confirm: async () => true,
    run: async (provider, args) => {
      assert.equal(provider, "codex");
      if (args[0] === "list")
        return { available: [cx], installed: installed ? [cx] : [] };
      calls.push(args);
      installed = args[0] === "add";
    },
  });
  assert.equal(
    (await request("codex", "install", "forged@openai-curated")).error,
    "invalid",
  );
  assert.equal(
    (await request("codex", "install", id)).items[0].installed,
    true,
  );
  assert.equal((await request("codex", "install", id)).error, "invalid");
  assert.equal(
    (await request("codex", "remove", id)).items[0].installed,
    false,
  );
  assert.deepEqual(calls, [
    ["add", id],
    ["remove", id],
  ]);
});

test("no installation without confirmation and no false success when CLI state is unchanged", async () => {
  let ok = false,
    changes = 0;
  const request = pluginStore({
    confirm: async () => ok,
    run: async (_, args) => {
      if (args[0] === "list") return { installed: [], available: [cx] };
      changes++;
    },
  });
  assert.equal((await request("codex", "install", id)).cancelled, true);
  assert.equal(changes, 0);
  ok = true;
  assert.equal((await request("codex", "install", id)).error, "verify");
  assert.equal(changes, 1);
});

test("Claude validates the official source and limits changes to user scope", async () => {
  let source = "other/repo",
    installed = false;
  const calls = [];
  const request = pluginStore({
    confirm: async () => true,
    run: async (_, args) => {
      if (args[0] === "marketplace")
        return [
          { name: "claude-plugins-official", source: "github", repo: source },
        ];
      if (args[0] === "list")
        return {
          installed: installed ? [{ id: cc, scope: "user" }] : [],
          available: installed ? [] : [{ pluginId: cc }],
        };
      calls.push(args);
      installed = args[0] === "install";
    },
  });
  assert.equal((await request("claude", "install", cc)).error, "source");
  source = "anthropics/claude-plugins-official";
  assert.equal((await request("claude", "install", cc)).changed, true);
  assert.equal((await request("claude", "remove", cc)).changed, true);
  assert.deepEqual(calls, [
    ["install", cc, "--scope", "user"],
    ["uninstall", cc, "--scope", "user", "--keep-data"],
  ]);
});

test("Claude only registers the fixed official repository after approval", async () => {
  let connected = false;
  const request = pluginStore({
    confirm: async () => true,
    run: async (_, args) => {
      if (args[0] === "list") return { installed: [], available: [] };
      if (args[1] === "list")
        return connected
          ? [
              {
                name: "claude-plugins-official",
                source: "github",
                repo: "anthropics/claude-plugins-official",
              },
            ]
          : [];
      assert.deepEqual(args, [
        "marketplace",
        "add",
        "anthropics/claude-plugins-official",
      ]);
      connected = true;
    },
  });
  assert.equal((await request("claude", "connect", "fake")).registered, true);
});
