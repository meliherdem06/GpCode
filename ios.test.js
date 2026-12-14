const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { developerDir, simulator } = require("./ios");
const root = "/Applications/Xcode Beta.app/Contents/Developer";
const device = () => ({
  id: "F62E3582-60F2-4CDD-B916-6FC9169E4069",
  kind: "ios",
  label: "iPhone",
  on: false,
});
test("uses selected Xcode path and falls back when only command-line tools are selected", async () => {
  assert.equal(
    await developerDir(
      async () => root + "\n",
      (p) => p === root + "/usr/bin/simctl",
    ),
    root,
  );
  assert.equal(
    await developerDir(
      async () => "/Library/Developer/CommandLineTools",
      (p) => p === "/Applications/Xcode.app/Contents/Developer/usr/bin/simctl",
    ),
    "/Applications/Xcode.app/Contents/Developer",
  );
  await assert.rejects(
    developerDir(
      async () => "",
      () => false,
    ),
    /Xcode/,
  );
});
test("deduplicates boot, waits for the selected UDID, reopens and attaches the preview", async () => {
  const d = device(),
    calls = [];
  const host = simulator(
    async (file, args, opts) => {
      if (file === "/usr/bin/open") {
        assert.deepEqual(args, [
          root + "/Applications/Simulator.app",
          "--args",
          "-CurrentDeviceUDID",
          d.id,
        ]);
        calls.push("open");
        return;
      }
      assert.deepEqual(args, ["simctl", "bootstatus", d.id, "-b"]);
      assert.equal(opts.env.DEVELOPER_DIR, root);
      assert.equal(opts.timeout, 180000);
      calls.push("ready");
    },
    {
      resolve: async () => root,
      request: async (op, target, dir) => {
        assert.equal(dir, root);
        assert.equal(target.id, d.id);
        calls.push(op);
        return "frame";
      },
    },
  );
  await Promise.all([host.control(d, "boot"), host.control(d, "boot")]);
  assert.deepEqual(calls, ["boot", "open", "ready", "attach"]);
  await host.control(d, "boot");
  assert.equal(await host.control(d, "screen"), "frame");
  await host.control(d, "shutdown");
  assert.deepEqual(calls.slice(4), [
    "open",
    "ready",
    "attach",
    "screen",
    "shutdown",
  ]);
  assert.equal(d.on, false);
});
test("missing Launch Services entry and failed helper still allow in-app preview", async () => {
  const d = device(),
    calls = [];
  const host = simulator(
    async (file, args) => {
      calls.push(args[1]);
      if (file.endsWith("open"))
        throw Error("Unable to find application named 'Simulator'");
      if (args[1] === "io") return Buffer.from("\x89PNG", "latin1");
    },
    {
      resolve: async () => root,
      request: async () => {
        throw Error("no native helper");
      },
    },
  );
  const r = await host.control(d, "boot");
  assert.match(r.warning, /önizleme/);
  assert.match(await host.control(d, "screen"), /^data:image\/png/);
  assert.ok(calls.includes("bootstatus"));
});
test("failed boot is retryable and never claims readiness", async () => {
  let fail = true;
  const d = device();
  const host = simulator(
    async (file) => {
      if (fail && file.endsWith("xcrun"))
        throw Object.assign(Error(), { killed: true });
    },
    { resolve: async () => root, request: async () => {} },
  );
  await assert.rejects(host.control(d, "boot"), /hazır olmadı/);
  assert.equal(d.on, false);
  fail = false;
  await host.control(d, "boot");
  assert.equal(d.on, true);
});
test("a slow CoreSimulator cold start retries once with a longer timeout", async () => {
  const attempts = [];
  const host = simulator(
    async (file, args, options) => {
      assert.deepEqual(args, ["simctl", "list", "devices", "available", "-j"]);
      attempts.push(options.timeout);
      if (attempts.length === 1)
        throw Object.assign(Error("timeout"), { killed: true });
      return '{"devices":{}}';
    },
    { resolve: async () => root },
  );
  assert.equal(await host.list(), '{"devices":{}}');
  assert.deepEqual(attempts, [30000, 60000]);
});
test("first screen capture tolerates a late Simulator display", async () => {
  let calls = 0;
  const host = simulator(
    async (file, args) => {
      assert.equal(args[1], "io");
      if (++calls === 1) throw Error("display unavailable");
      return Buffer.from("\x89PNG", "latin1");
    },
    { resolve: async () => root },
  );
  assert.match(await host.control(device(), "screen"), /^data:image\/png/);
  assert.equal(calls, 2);
});
