const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { prepare } = require("../../packages/workbench/workbench");
test("device setup persists opt-out and imports separate logins without linking existing history", (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gp engine "));
  t.after(() => fs.rmSync(tmp, { force: true, recursive: true }));
  const base = path.join(tmp, "workbench");
  for (const dir of ["app/node_modules/agent-device", "app/device-hub"]) {
    fs.mkdirSync(path.join(tmp, dir), { recursive: true });
    fs.writeFileSync(path.join(tmp, dir, "package.json"), "{}");
  }
  const profiles = ["a", "b"].map((x) => ({ id: x.repeat(36), label: x }));
  for (const p of profiles) {
    const d = path.join(tmp, "codex", p.id);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, "auth.json"), p.label);
  }
  prepare(base, tmp, profiles);
  const file = path.join(base, "userdata/settings.json");
  const cfg = JSON.parse(fs.readFileSync(file));
  assert.ok(cfg.enableDeviceSupport && cfg.enableAgentDeviceAccess);
  const [a, b] = Object.values(cfg.providerInstances);
  assert.equal(a.config.homePath, b.config.homePath);
  assert.notEqual(a.config.shadowHomePath, b.config.shadowHomePath);
  assert.equal(
    fs.readFileSync(path.join(b.config.shadowHomePath, "auth.json"), "utf8"),
    "b",
  );
  cfg.enableAgentDeviceAccess = false;
  fs.writeFileSync(file, JSON.stringify(cfg));
  prepare(base, tmp, profiles);
  assert.equal(
    JSON.parse(fs.readFileSync(file)).enableAgentDeviceAccess,
    false,
  );
});
test("bundled iOS input opens one UDID-specific session and sends gestures", async () => {
  const { input } = require("../../packages/core/ios-input");
  const d = { kind: "ios", on: true, id: "test-phone" },
    calls = [];
  const invoke = async (node, args) => calls.push(args);
  await input(d, "tap", [8, 9], invoke);
  await input(d, "swipe", [2, 3, 4, 5], invoke);
  assert.deepEqual(
    calls.map((a) => a[1]),
    ["open", "press", "swipe"],
  );
  for (const args of calls) {
    assert.match(args[0], /agent-device\.mjs$/);
    assert.equal(args.at(-1), d.id);
  }
});
test("only project markers in the workspace or ios directory trigger the device panel", async (t) => {
  const { isAppleProject } = require("../../packages/workbench/workbench");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "Otobüscüm "));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  for (const cwd of [null, ".", tmp, tmp + "\0"])
    assert.equal(await isAppleProject(cwd), false);
  for (const name of [
    "Game.xcodeproj",
    "ios/Game.xcworkspace",
    "Game.storekit",
  ]) {
    const file = path.join(tmp, name);
    if (name.endsWith(".storekit")) fs.writeFileSync(file, "{}");
    else fs.mkdirSync(file, { recursive: true });
    assert.equal(await isAppleProject(tmp), true);
    fs.rmSync(file, { recursive: true });
    assert.equal(await isAppleProject(tmp), false);
  }
});
test("frame capture rejects device names, aliases and additional arguments", async () => {
  const { simulatorFrame } = require("../../packages/workbench/workbench");
  for (const id of [
    null,
    "booted",
    "iPhone",
    "--help",
    "F62E3582-60F2-4CDD-B916-6FC9169E4069 /tmp/file",
  ]) {
    assert.equal(await simulatorFrame(id), null);
  }
});
test("recovery waits only for the selected local Simulator UUID", async () => {
  const { recoverSimulator } = require("../../packages/workbench/workbench");
  const called = [],
    run = async (...args) => called.push(args);
  const id = "F62E3582-60F2-4CDD-B916-6FC9169E4069";
  assert.equal(await recoverSimulator("booted", run), false);
  assert.equal(await recoverSimulator(id, run), true);
  assert.deepEqual(called, [
    ["/usr/bin/xcrun", ["simctl", "bootstatus", id, "-b"], { timeout: 180000 }],
  ]);
});

test("embedded iPhone boot and input do not launch an external Simulator window", (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gp-embedded-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const agent = "node_modules/agent-device/dist/src/";
  const files = [
    "device-hub/vendor/serve-sim/dist/serve-sim.js",
    agent + "simulator.js",
    agent + "system-surface-foreground.js",
  ];
  fs.mkdirSync(path.join(tmp, agent), { recursive: true });
  for (const file of files.slice(1))
    fs.copyFileSync(path.resolve(file), path.join(tmp, file));
  require("../../packages/workbench/device-hub.cjs")(path.join(tmp, "device-hub"), "arm64");
  require("../../platforms/macos/embedded-simulator.cjs")(tmp);
  for (const file of files) {
    const src = fs.readFileSync(path.join(tmp, file), "utf8");
    assert.doesNotMatch(src, /J\.run\("\/usr\/bin\/open",Q\)|`-g`,`-a`,`Simulator`/);
    require("node:child_process").execFileSync(process.execPath, ["--check", "--input-type=module"], {input: src});
  }
});
