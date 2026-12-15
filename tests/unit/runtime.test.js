const test = require("node:test");
const assert = require("node:assert/strict");
const {
  supported,
  launchOptions,
} = require("../../packages/workbench/runtime");

test("one desktop entry selects the shared workbench only on supported binaries", () => {
  assert.ok(supported("win32", "x64"));
  assert.ok(supported("darwin", "arm64"));
  assert.equal(supported("darwin", "x64"), false);
  assert.equal(supported("win32", "arm64"), false);
});

test("Windows keeps one PATH, preserves spaces and resolves the bundled native tools first", () => {
  const env = { Path: "C:\\Windows\\System32", PATH: "C:\\Other" };
  const spec = launchOptions("D:\\My Apps\\GpCode", env, "win32");
  assert.equal(spec.exe, "D:\\My Apps\\GpCode\\workbench\\t3.exe");
  assert.equal(spec.stdio[spec.fd], "pipe");
  assert.equal(env.Path, undefined);
  assert.deepEqual(env.PATH.split(";"), [
    "D:\\My Apps\\GpCode\\runtime\\bin",
    "D:\\My Apps\\GpCode\\tools\\codex\\bin",
    "D:\\My Apps\\GpCode\\tools\\codex\\codex-path",
    "D:\\My Apps\\GpCode\\tools\\git\\cmd",
    "C:\\Windows\\System32",
  ]);
});

test("Mac preserves its private bootstrap pipe and native command paths", () => {
  const env = { PATH: "/bin" };
  const spec = launchOptions(
    "/Applications/GpCode.app/Contents/Resources",
    env,
    "darwin",
  );
  assert.equal(spec.fd, 3);
  assert.equal(spec.stdio[3], "pipe");
  assert.match(spec.exe, /\/workbench\/t3$/);
  assert.match(env.PATH, /\/codex\/codex-path:\/bin:/);
  assert(!env.PATH.includes(";"));
});

test("automatic device selection ignores real devices, other platforms and remote hosts", () => {
  const { selectVirtual } = require("../../packages/workbench/devices");
  const hosts = [
    { id: "a", kind: "local" },
    { id: "b", kind: "ssh" },
  ];
  const phone = {
    platform: "android",
    name: "Pixel",
    hostId: "a",
    physical: false,
  };
  const excluded = [
    { ...phone, physical: true },
    { ...phone, hostId: "b" },
    { ...phone, supported: false },
  ];
  assert.equal(selectVirtual(excluded, hosts, "android"), undefined);
  const running = { ...phone, booted: true },
    ios = { ...phone, platform: "ios", name: "iPhone" };
  const devices = [...excluded, ios, phone, running];
  assert.equal(selectVirtual(devices, hosts, "android"), running);
  assert.equal(selectVirtual(devices, hosts, "ios"), ios);
});
