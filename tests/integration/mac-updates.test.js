const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { updates, names } = require("../../apps/desktop/updates");

function setup(t) {
  const win = Object.assign(new EventEmitter(), {
    isDestroyed: () => false,
    webContents: new EventEmitter(),
  });
  t.after(() => win.emit("closed"));
  const sent = [];
  win.webContents.send = (_, data) => sent.push(data);
  const version = "1.1.3",
    { zip, channel } = names(process.arch, version);
  const info = {
    version,
    path: zip,
    sha512: "checksum",
    files: [{ url: zip, sha512: "checksum" }],
  };
  const api = {
    app: {
      getVersion: () => "1.1.2",
      getPath: () => "/Applications/GpCode.app/Contents/MacOS/GpCode",
      isPackaged: true,
    },
    net: {
      fetch: async (url) => {
        assert.ok(url.endsWith("/latest/download/" + channel));
        return { ok: true, json: async () => info };
      },
    },
    dialog: { showMessageBox: async () => ({ response: 1 }) },
  };
  const mac = Object.assign(new EventEmitter(), {
    setFeedURL({ url }) {
      assert.ok(url.endsWith("/download/v1.1.3/"));
    },
    async checkForUpdates() {
      this.emit("update-available", info);
      return { isUpdateAvailable: true, updateInfo: info };
    },
  });
  return { mac, sent, win, api, run: updates(win, api, () => true, mac) };
}
test("Mac full download retry, progress replay, and user-confirmed install", async (t) => {
  const { mac, sent, win, run } = setup(t);
  let installed = 0,
    calls = 0;
  mac.quitAndInstall = () => installed++;
  mac.downloadUpdate = async () => {
    calls++;
    if (!mac.disableDifferentialDownload) {
      const err = Error("Range unsupported");
      mac.emit("error", err);
      throw err;
    }
    mac.emit("download-progress", { percent: 47 });
    assert.equal(sent.at(-1).percent, 47);
    mac.emit("update-downloaded");
  };
  await run("check");
  assert.equal(calls, 2);
  assert.equal(installed, 0);
  assert.equal(sent.at(-1).ready, true);
  assert.equal(sent.at(-1).next, "1.1.3");
  // First load and subsequent reloads must both preserve the ready notice.
  win.webContents.emit("did-finish-load");
  win.webContents.emit("did-finish-load");
  assert.equal(sent.at(-1).ready, true);
  await run("menu");
  assert.equal(installed, 1);
});
test("Mac signature failure stays blocked and is distinct from a network failure", async (t) => {
  const { mac, sent, run, api } = setup(t);
  let calls = 0;
  mac.downloadUpdate = async () => {
    calls++;
    throw Error("code signature invalid");
  };
  await run("check");
  assert.equal(calls, 1);
  assert.match(sent.at(-1).msg, /imza/);
  assert.equal(sent.at(-1).ready, false);
  api.net.fetch = async () => {
    throw Error("offline");
  };
  await run("check");
  assert.doesNotMatch(sent.at(-1).msg, /imza/);
  assert.equal(sent.at(-1).failed, true);
});
test("Mac mounted disk images explain installation instead of attempting an update", async (t) => {
  const { api, sent, run } = setup(t);
  api.app.getPath = () => "/Volumes/GpCode/GpCode.app/Contents/MacOS/GpCode";
  await run("check");
  assert.match(sent.at(-1).msg, /Uygulamalar/);
});
