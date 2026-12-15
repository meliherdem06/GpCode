const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { execFileSync } = require("node:child_process");
const { prepare } = require("../../packages/workbench/workbench");
const { workspaceAccounts } = require("../../packages/workbench/quota.cjs");
const { quotaAction } = require("../../packages/core/quota");
const root = path.resolve(__dirname, "../..");
test("both packages resolve the same desktop entry, local web resources and CLI", () => {
  const pkg = require("../../package.json");
  assert.equal(pkg.main, "apps/desktop/main.js");
  assert.ok(fs.existsSync(path.join(root, pkg.main)));
  const page = path.join(root, "apps/desktop/index.html");
  for (const [, url] of fs
    .readFileSync(page, "utf8")
    .matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (!url.startsWith("http"))
      assert.ok(fs.existsSync(path.resolve(path.dirname(page), url)), url);
  }
  const output = execFileSync(
    process.execPath,
    [path.join(root, pkg.bin.gpcode), "--help"],
    { cwd: os.tmpdir(), encoding: "utf8" },
  );
  assert.match(output, /gpcode .*limits/);
  const config = require("../../platforms/windows/builder.cjs");
  assert.equal(
    config.publish[0].repo,
    require("../../apps/desktop/updates").repo.split("/")[1],
  );
  assert.equal(config.appId, "com.gpcode.windows");
});

test("account migration and quota changes preserve the workspace and each account's credentials", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "GpCode migration "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const base = path.join(dir, "workbench");
  const profiles = ["a", "b"].map((label) => ({ id: label.repeat(36), label }));
  for (const sub of ["app/node_modules/agent-device", "app/device-hub"]) {
    const target = path.join(dir, sub);
    fs.mkdirSync(target, { recursive: true });
    fs.writeFileSync(path.join(target, "package.json"), "{}");
  }
  for (const p of profiles) {
    const home = path.join(dir, "codex", p.id);
    fs.mkdirSync(home, { recursive: true });
    fs.writeFileSync(path.join(home, "auth.json"), p.label);
  }
  prepare(base, dir, profiles);
  const config = () =>
    JSON.parse(fs.readFileSync(path.join(base, "userdata/settings.json")))
      .providerInstances;
  const providers = config(),
    now = Date.now();
  const entries = Object.entries(providers).map(([id, item]) => ({
    instanceId: id,
    displayName: item.displayName,
    driverKind: item.driver,
    enabled: item.enabled,
    installed: true,
    isAvailable: true,
    status: "ready",
    models: [{ slug: "gpt" }],
    continuationGroupKey: item.config.homePath,
    snapshot: {
      auth: {
        status: "authenticated",
        email: item.displayName + "@example.org",
      },
      usageLimits: {
        checkedAt: new Date(now).toISOString(),
        windows: [{ usedPercent: id === "codex" ? 100 : 5 }],
      },
    },
  }));
  const rows = workspaceAccounts(
    entries,
    "gpt",
    entries[0].continuationGroupKey,
    () => null,
  );
  const memory = new Map();
  assert.equal(quotaAction(rows, "codex", "gpt", true, memory, now), undefined);
  const target = quotaAction(rows, "codex", "gpt", false, memory, now).target;
  assert.equal(providers[target].displayName, "b");
  const auth = (id) =>
    path.join(providers[id].config.shadowHomePath, "auth.json");
  fs.writeFileSync(auth(target), "refreshed");
  prepare(base, dir, profiles.reverse());
  assert.deepEqual(config(), providers);
  assert.equal(fs.readFileSync(auth(target), "utf8"), "refreshed");
  assert.equal(fs.readFileSync(auth("codex"), "utf8"), "a");
});

test("Windows device panel recognizes native and nested Android projects, not generic Gradle projects", async (t) => {
  const { isAndroidProject } = require("../../packages/workbench/devices");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "GpCode Android "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, "build.gradle"), "");
  assert.equal(await isAndroidProject(dir), false);
  assert.equal(await isAndroidProject("relative"), false);
  const project = path.join(dir, "android");
  const src = path.join(project, "app", "src", "main");
  fs.mkdirSync(src, { recursive: true });
  fs.writeFileSync(path.join(src, "AndroidManifest.xml"), "<manifest/>");
  assert.ok(await isAndroidProject(dir));
  assert.ok(await isAndroidProject(project));
});
