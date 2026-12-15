const test = require("node:test"),
  assert = require("node:assert/strict"),
  { EventEmitter } = require("node:events"),
  { PassThrough } = require("node:stream");
const { updates } = require("../../platforms/windows/updates");
const { recorder } = require("../../platforms/windows/voice");
const { codexCommand, dataRoot } = require("../../platforms/windows/platform");
test("Codex uses the Windows native binary installed by npm", () => {
  const env = { Path: "C:\\Tools", APPDATA: "C:\\Users\\A B" };
  const command = codexCommand(
    env,
    (path) =>
      path.startsWith(env.APPDATA) &&
      path.endsWith("vendor\\x86_64-pc-windows-msvc\\bin\\codex.exe"),
    "win32",
    "x64",
  );
  assert.match(command, /codex-win32-x64/);
  assert.ok(command.startsWith(env.APPDATA));
  assert.equal(dataRoot({ GPCODE_DATA: "override" }), "override");
});
test("Windows updater defers a downloaded package until restart confirmation", async (t) => {
  const win = Object.assign(new EventEmitter(), {
    webContents: new EventEmitter(),
    isDestroyed: () => false,
  });
  t.after(() => win.emit("closed"));
  const messages = [];
  win.webContents.send = (_, m) => messages.push(m);
  let response = 0,
    installs = 0,
    checks = 0;
  const updater = Object.assign(new EventEmitter(), {
    checkForUpdates() {
      checks++;
    },
    quitAndInstall() {
      installs++;
    },
  });
  const handle = updates(
    win,
    {
      app: { isPackaged: true },
      dialog: { showMessageBox: async () => ({ response }) },
    },
    updater,
  );
  await handle("check");
  assert.equal(checks, 1);
  assert.equal(updater.autoInstallOnAppQuit, false);
  updater.emit("update-downloaded");
  await new Promise((r) => setImmediate(r));
  assert.equal(installs, 0);
  assert.equal(messages.at(-1).ready, true);
  response = 1;
  await handle("install");
  assert.equal(installs, 1);
});
test("dictation defaults to local, returns only final text once and drops cancelled callbacks", () => {
  const output = [],
    children = [];
  const mic = recorder(
    (m) => output.push(m),
    (exe, args, options) => {
      const c = Object.assign(new EventEmitter(), {
        args,
        options,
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
  assert.equal(c.options.env.GPCODE_SPEECH_LANGUAGE, "tr-TR");
  assert.ok(c.options.windowsHide);
  say(c, "partial", "merhaba");
  mic.stop("one");

  say(c, "final", "merhaba");
  say(c, "final", "duplicate");
  mic.start("helper", { language: "en-US", token: "two" });
  mic.cancel();
  say(children[1], "final", "late");
  assert.deepEqual(
    output.map((m) => m.text),
    ["merhaba", "merhaba"],
  );
  assert.ok(children.every((c) => c.dead));
});
test("installer provides native tools with no system Node, Git or Codex", () => {
  const env = { Path: "C:\\Windows\\System32" };
  const root = "C:\\GpCode Test\\resources";
  require("../../platforms/windows/platform").useBundledTools(root, env);
  const exe = root + "\\tools\\codex\\bin\\codex.exe";
  assert.equal(
    codexCommand(env, (file) => file === exe, "win32", "x64"),
    exe,
  );
  assert.ok(env.Path.includes(root + "\\tools\\git\\cmd;"));
  assert.ok(env.Path.endsWith("C:\\Windows\\System32"));
  const { nsis } = require("../../platforms/windows/builder.cjs");
  assert.equal(nsis.oneClick, true);
  assert.ok(!nsis.allowToChangeInstallationDirectory);
});

test("manual Windows update reports real byte counts and offers installation immediately", async (t) => {
  const win = Object.assign(new EventEmitter(), {
    webContents: new EventEmitter(),
    isDestroyed: () => false,
  });
  t.after(() => win.emit("closed"));
  const sent = [];
  win.webContents.send = (_, event) => sent.push(event);
  let installs = 0;
  const updater = Object.assign(new EventEmitter(), {
    async checkForUpdates() {
      this.emit("update-available", { version: "1.1.4" });
      this.emit("download-progress", { transferred: 7, total: 20 });
      this.emit("update-downloaded");
    },
    quitAndInstall() {
      installs++;
    },
  });
  const check = updates(
    win,
    {
      app: { getVersion: () => "1.1.3", isPackaged: true },
      dialog: { showMessageBox: async () => ({ response: 1 }) },
    },
    updater,
    false,
  );
  await check("menu");
  assert.equal(sent.find((e) => e.total).percent, 35);
  assert.equal(installs, 1);
  assert.equal(sent.at(-1).phase, "installing");
});
