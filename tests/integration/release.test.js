const test = require("node:test"),
  assert = require("node:assert/strict"),
  { EventEmitter } = require("node:events"),
  { PassThrough } = require("node:stream");
const { identity } = require("../../platforms/macos/release.cjs");
const { names, manifest, updates } = require("../../apps/desktop/updates");
const { recorder } = require("../../apps/desktop/voice");
test("only an unambiguous Developer ID Application identity is accepted", () => {
  const a = "A".repeat(40),
    b = "B".repeat(40);
  const apple = a + ' "Apple Development: Demo"';
  const one = a + ' "Developer ID Application: Demo (TEAM)"';
  assert.throws(() => identity(apple));
  assert.equal(identity(one), a);
  assert.throws(() => identity(one + "\n" + one.replace(a, b)));
  assert.equal(identity(one + "\n" + one.replace(a, b), b), b);
});
test("static Squirrel feeds route each architecture to the correct tagged ZIP", () => {
  for (const arch of ["arm64", "x64"]) {
    const f = manifest(arch, "0.6.1");
    assert.equal(f.currentRelease, "0.6.1");
    assert.equal(
      f.releases[0].updateTo.url,
      "https://github.com/meliherdem06/GpCode/releases/download/v0.6.1/GpCode-0.6.1-darwin-" +
        arch +
        ".zip",
    );
  }
  assert.throws(() => names("x64", "../unsafe"));
});
test("updates require valid signature and complete release, allow deferring restart", async (t) => {
  const win = Object.assign(new EventEmitter(), {
    webContents: new EventEmitter(),
    isDestroyed: () => false,
  });
  t.after(() => win.emit("closed"));
  const messages = [];
  win.webContents.send = (_, m) => messages.push(m);
  let signed = false,
    response = 0,
    installs = 0,
    checks = 0,
    feed;
  const autoUpdater = Object.assign(new EventEmitter(), {
    checkForUpdates() {
      checks++;
    },
    setFeedURL(o) {
      feed = o;
    },
    quitAndInstall() {
      installs++;
    },
  });
  const release = { tag_name: "v0.10.0", assets: [] };
  const api = {
    app: { getVersion: () => "0.6.0", isPackaged: true },
    net: { fetch: async () => ({ ok: true, json: async () => release }) },
    autoUpdater,
    dialog: { showMessageBox: async () => ({ response }) },
  };
  const handle = updates(win, api, () => signed);
  await handle("check");
  assert.match(messages.at(-1).msg, /elle/);
  signed = true;
  await handle("check");
  assert.equal(checks, 0);
  release.assets = Object.values(names(process.arch, "0.10.0")).map((name) => ({
    name,
  }));
  await handle("check");
  assert.equal(checks, 1);
  assert.equal(feed.serverType, "json");
  assert.ok(feed.url.endsWith("/v0.10.0/GpCode-" + process.arch + ".json"));
  autoUpdater.emit("update-downloaded");
  await new Promise((r) => setImmediate(r));
  assert.equal(installs, 0);
  response = 1;
  await handle("install");
  assert.equal(installs, 1);
});
test("dictation defaults to local, returns only final text once and drops cancelled callbacks", () => {
  const output = [],
    children = [];
  const mic = recorder(
    (m) => output.push(m),
    (exe, args) => {
      const c = Object.assign(new EventEmitter(), {
        args,
        stdin: new PassThrough(),
        stdout: new PassThrough(),
        kill() {
          this.dead = true;
        },
      });
      children.push(c);
      return c;
    },
  );
  const say = (child, event, text) =>
    child.stdout.write(JSON.stringify({ event, text }) + "\n");
  mic.start("helper", { language: "tr-TR", token: "one" });
  const [c] = children;
  assert.deepEqual(c.args, ["tr-TR", "local"]);
  say(c, "partial", "mer");
  mic.stop("one");
  assert.equal(c.stdin.read().toString(), "stop\n");
  say(c, "final", "merhaba");
  say(c, "final", "duplicate");
  mic.start("helper", { language: "en-US", network: true, token: "two" });
  mic.cancel();
  say(children[1], "final", "late");
  assert.deepEqual(
    output.map((m) => m.text),
    ["mer", "merhaba"],
  );
  assert.ok(children.every((c) => c.dead));
});
test("sign executable code and bundles, leave Electron resources sealed by the enclosing bundle", (t) => {
  const fs = require("node:fs"),
    path = require("node:path"),
    os = require("node:os");
  const { resourceOnly } = require("../../platforms/macos/sign.cjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-sign-"));
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  assert.equal(resourceOnly(dir), false);
  for (const [file, header, expected] of [
    ["locale.pak", "0500000001000000", true],
    ["snapshot.bin", "00000000", true],
    ["GpCode.icns", "69636e73", true],
    ["codex", "cffaedfe", false],
    ["native.node", "cafebabe", false],
    ["helper", "cafebabf", false],
  ]) {
    const target = path.join(dir, file);
    fs.writeFileSync(target, Buffer.from(header, "hex"));
    assert.equal(resourceOnly(target), expected, file);
  }
  assert.throws(() => resourceOnly(path.join(dir, "missing")), /ENOENT/);
});
test("DMG and differential feeds stay architecture-specific and match the ZIP bytes", async (t) => {
  const fs = require("node:fs"),
    path = require("node:path"),
    os = require("node:os");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp dist "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const { metadata, configure } = require("../../platforms/macos/distribution.cjs");
  for (const arch of ["arm64", "x64"]) {
    const f = names(arch, "1.0.0");
    assert.equal(f.dmg, "GpCode-" + arch + ".dmg");
    assert.equal(f.channel, "gpcode-" + arch + "-mac.yml");
    configure(dir, arch);
    const data = require("node:crypto").randomBytes(524288);
    fs.writeFileSync(path.join(dir, f.zip), data);
    metadata(dir, arch, "1.0.0");
    const channel = JSON.parse(fs.readFileSync(path.join(dir, f.channel)));
    assert.equal(channel.files[0].url, f.zip);
    assert.equal(
      channel.sha512,
      require("node:crypto").createHash("sha512").update(data).digest("base64"),
    );
    const map = JSON.parse(
      require("node:zlib").gunzipSync(fs.readFileSync(path.join(dir, f.map))),
    );
    assert.equal(
      map.files[0].sizes.reduce((a, b) => a + b, 0),
      data.length,
    );
  }
});
test("first update seeds a local cache and later updates reuse it", async (t) => {
  const fs = require("node:fs"),
    path = require("node:path"),
    os = require("node:os");
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "gp seed "));
  t.after(() => fs.rmSync(cacheDir, { recursive: true, force: true }));
  let calls = 0;
  for (let i = 0; i < 2; i++) {
    await require("../../apps/desktop/delta").seed(
      { getVersion: () => "1.1.3", getPath: () => "/Applications/GpCode.app/Contents/MacOS/GpCode" },
      { getOrCreateDownloadHelper: async () => ({ cacheDir }) },
      async (bin, args) => {
        calls++;
        if (calls === 1) assert.equal(args.at(-2), "/Applications/GpCode.app");
        else
          assert.equal(
            bin,
            "/Applications/GpCode.app/Contents/Resources/gp-blockmap",
          );
        fs.writeFileSync(args.at(-1), "test");
      },
    );
  }
  assert.equal(calls, 2);
});
