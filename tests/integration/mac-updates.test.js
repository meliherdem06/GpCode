const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { updates, names } = require("../../apps/desktop/updates");

function setup(t, native, dir) {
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
    autoUpdater: native,
    app: {
      getVersion: () => "1.1.2",
      getPath: (key) =>
        key === "userData"
          ? dir
          : "/Applications/GpCode.app/Contents/MacOS/GpCode",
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
test("Mac progress replay and user-confirmed install", async (t) => {
  const { mac, sent, win, run } = setup(t);
  let installed = 0,
    calls = 0;
  mac.quitAndInstall = () => installed++;
  mac.downloadUpdate = async () => {
    calls++;
    mac.emit("download-progress", { percent: 47 });
    assert.equal(sent.at(-1).percent, 47);
    mac.emit("update-downloaded");
  };
  await run("check");
  assert.equal(calls, 1);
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

function staged(t) {
  const fs = require("node:fs"),
    path = require("node:path");
  const dir = fs.mkdtempSync(
    path.join(require("node:os").tmpdir(), "gp-stage-"),
  );
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const native = new EventEmitter();
  const flow = setup(t, native, dir);
  const receipt = require("../../apps/desktop/update-status").installReceipt(
    flow.api.app,
    process.arch,
  );
  let checks = 0,
    installs = 0,
    prompts = 0;
  native.checkForUpdates = () => checks++;
  native.quitAndInstall = () => installs++;
  flow.api.dialog.showMessageBox = async () => {
    prompts++;
    return { response: 1 };
  };
  flow.mac.downloadUpdate = async () => {
    flow.mac.emit("download-progress", {
      transferred: 42,
      total: 100,
      percent: 99,
    });
    assert.equal(flow.sent.at(-1).percent, 42);
    assert.equal(flow.sent.at(-1).total, 100);
    flow.mac.emit("update-downloaded", { version: "1.1.3" });
  };
  return {
    ...flow,
    native,
    receipt,
    counts: () => [prompts, checks, installs],
  };
}

test("one manual approval stages the download and waits for native Mac verification", async (t) => {
  const { run, native, receipt, counts, api, sent } = staged(t);
  await run("menu");
  await run("menu");
  assert.deepEqual(counts(), [1, 1, 0]);
  assert.equal(sent.at(-1).phase, "installing");
  assert.equal(receipt.read(), undefined);
  native.emit("update-downloaded");
  native.emit("update-downloaded");
  assert.deepEqual(counts(), [1, 1, 1]);
  assert.match(receipt.read(), /tamamlanmadı/);
  assert.equal(receipt.read(), undefined);
  receipt.write("1.1.3");
  api.app.getVersion = () => "1.1.3";
  assert.match(receipt.read(), /tamamlandı/);
});

test("failed native verification and checksum errors never install", async (t) => {
  const { run, native, mac, counts, sent, receipt } = staged(t);
  await run("menu");
  mac.emit("error", Error("signature invalid"));
  native.emit("update-downloaded");
  assert.equal(counts()[2], 0);
  assert.equal(receipt.read(), undefined);
  assert.match(sent.at(-1).msg, /imza/);
  let calls = 0;
  mac.downloadUpdate = async () => {
    calls++;
    throw Error("sha512 checksum mismatch");
  };
  await run("menu");
  assert.equal(calls, 1);
  assert.match(sent.at(-1).msg, /bütünlük/);
  assert.equal(counts()[2], 0);
});

test("opting in during automatic download handles completion while dialog is open", async (t) => {
  const { run, native, mac, counts, api } = staged(t);
  let finish, approve;
  mac.downloadUpdate = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  api.dialog.showMessageBox = () =>
    new Promise((resolve) => {
      approve = resolve;
    });
  const download = run("check");
  await new Promise((resolve) => setImmediate(resolve));
  const consent = run("menu");
  mac.emit("update-downloaded");
  finish();
  await download;
  assert.equal(counts()[1], 0);
  approve({ response: 1 });
  await consent;
  native.emit("update-downloaded");
  assert.equal(counts()[2], 1);
});

test("cancel before download leaves the update available without installing", async (t) => {
  const { run, mac, api, sent, counts } = staged(t);
  api.dialog.showMessageBox = async () => ({ response: 0 });
  let downloads = 0;
  mac.downloadUpdate = async () => downloads++;
  await run("menu");
  assert.equal(downloads, 0);
  assert.equal(sent.at(-1).phase, "available");
  assert.equal(counts()[2], 0);
});

test("a background range failure never authorizes a full package", async (t) => {
  const { mac, run, sent, api } = setup(t);
  let calls = 0;
  mac.downloadUpdate = async () => {
    calls++;
    if (!mac.disableDifferentialDownload) throw Error("Range unsupported");
    mac.emit("update-downloaded", { version: "1.1.3" });
  };
  await run("check");
  assert.equal(calls, 1);
  assert.match(sent.at(-1).msg, /Tam paket indirilmedi/);
  const prompts = [];
  api.dialog.showMessageBox = async (_, d) => {
    prompts.push(d.buttons[1]);
    return { response: prompts.length === 1 ? 1 : 0 };
  };
  await run("menu");
  assert.equal(calls, 2);
  assert.deepEqual(prompts, ["İndir ve kur", "Tam paketi indir ve kur"]);
  assert.equal(sent.at(-1).ready, false);
});

test("mismatched release metadata blocks transfer", async (t) => {
  const { mac, run, sent } = setup(t);
  let downloads = 0;
  mac.downloadUpdate = async () => downloads++;
  mac.checkForUpdates = async () => ({
    isUpdateAvailable: true,
    updateInfo: {
      version: "1.1.3",
      files: [{ url: names(process.arch, "1.1.3").zip, sha512: "wrong" }],
    },
  });
  await run("check");
  assert.equal(downloads, 0);
  assert.equal(sent.at(-1).failed, true);
});

test("full transfer requires separate approval and uses the verified installer", async (t) => {
  const { mac, api, native, run, counts } = staged(t);
  const calls = [],
    prompts = [];
  api.dialog.showMessageBox = async (_, d) => {
    prompts.push(d.buttons[1]);
    return { response: 1 };
  };
  mac.downloadUpdate = async () => {
    calls.push(mac.disableDifferentialDownload);
    if (!mac.disableDifferentialDownload) throw Error("range unsupported");
    mac.emit("update-downloaded", { version: "1.1.3" });
  };
  await run("menu");
  assert.deepEqual(calls, [false, true]);
  assert.deepEqual(prompts, ["İndir ve kur", "Tam paketi indir ve kur"]);
  assert.equal(counts()[2], 0);
  native.emit("update-downloaded");
  assert.equal(counts()[2], 1);
});
