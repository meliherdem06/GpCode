const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const {
  compact,
  linkRuntime,
} = require("../../packages/workbench/compact.cjs");
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "GpCode test "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test("staged packages keep native helpers, runtime JS and licences", (t) => {
  const dir = fixture(t);
  assert.throws(() => compact(dir, "darwin-arm64"), /staged/);
  const files = [
    "package.json",
    "node_modules/abc/LICENSE",
    "node_modules/@xterm/xterm/lib/xterm.js",
    "node_modules/mediabunny/dist/modules/src/index.js",
    "node_modules/node-pty/prebuilds/darwin-arm64/pty.node",
    "node_modules/abc/code.js.map",
    "node_modules/abc/index.d.ts",
    "node_modules/node-pty/prebuilds/darwin-x64/pty.node",
  ];
  for (const file of files) {
    const full = path.join(dir, "app", file);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, "code");
  }
  assert.equal(compact(dir, "darwin-arm64"), 12);
  for (const [i, file] of files.entries())
    assert.equal(fs.existsSync(path.join(dir, "app", file)), i < 5);
  assert.equal(compact(dir, "darwin-arm64"), 0);
});
test(
  "only signing data may differ between aliased Mach-O libraries",
  { skip: process.platform === "win32" },
  (t) => {
    const dir = fixture(t),
      original = path.join(dir, "libonnxruntime.1.dylib"),
      alt = path.join(dir, "libonnxruntime.1.31.1.dylib");
    const data = Buffer.alloc(64);
    for (const [pos, n] of [
      [0, 0xfeedfacf],
      [16, 1],
      [32, 29],
      [36, 16],
      [40, 60],
      [44, 4],
    ])
      data.writeUInt32LE(n, pos);
    fs.writeFileSync(original, data);
    data[52] = 1;
    fs.writeFileSync(alt, data);
    assert.equal(linkRuntime(dir), 0);
    data[52] = 0;
    data[62] = 1;
    fs.writeFileSync(alt, data);
    assert.equal(linkRuntime(dir), 64);
    assert.equal(fs.readlinkSync(alt), path.basename(original));
    assert.equal(linkRuntime(dir), 0);
  },
);
