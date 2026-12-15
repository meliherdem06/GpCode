const repo = "meliherdem06/GpCode";
const releases = "https://github.com/" + repo + "/releases";
function names(arch, version) {
  if (!["arm64", "x64"].includes(arch) || !/^\d+\.\d+\.\d+$/.test(version))
    throw Error("Geçersiz mimari veya sürüm");
  return {
    dmg: "GpCode-" + arch + ".dmg",
    map: "GpCode-" + version + "-darwin-" + arch + ".zip.blockmap",
    channel: "gpcode-" + arch + "-mac.yml",
    zip: "GpCode-" + version + "-darwin-" + arch + ".zip",
    feed: "GpCode-" + arch + ".json",
  };
}
function manifest(arch, version) {
  const { zip } = names(arch, version);
  return {
    currentRelease: version,
    releases: [
      {
        version,
        updateTo: {
          version,
          name: "GpCode " + version,
          url: releases + "/download/v" + version + "/" + zip,
          pub_date: new Date().toISOString(),
        },
      },
    ],
  };
}
function updates(win, api = require("electron"), signed = verify) {
  if (process.platform === "win32" && api === require("electron"))
    return require("../../platforms/windows/updates").updates(win, api);
  const { app, dialog, net, shell } = api;
  const differential =
    process.platform === "darwin" &&
    app.isPackaged &&
    api === require("electron");
  const autoUpdater = differential
    ? new (require("electron-updater").MacUpdater)()
    : api.autoUpdater;
  if (differential) {
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.autoDownload = false;
    autoUpdater.allowDowngrade = false;
  }
  const version = app.getVersion(),
    arch = process.arch;
  let checking = false,
    ready = false,
    busy = false;
  let manual = false;
  const report = (msg) => {
    if (!win.isDestroyed()) win.webContents.send("upgrade", { msg, ready });
  };
  const finish = (msg) => {
    checking = false;
    report(msg);
    if (manual && !ready && !win.isDestroyed())
      dialog.showMessageBox(win, { message: msg }).catch(() => {});
    manual = false;
  };
  const restart = async () => {
    if (!ready || busy || win.isDestroyed()) return;
    busy = true;
    try {
      const { response } = await dialog.showMessageBox(win, {
        message: "Güncelleme indirildi. Şimdi kurulsun mu?",
        detail:
          "Yeniden başlatma açık terminalleri ve çalışan görevleri durdurur. Önce dosya ve taslaklarınızı kaydedin.",
        buttons: ["Daha sonra", "Yeniden başlat ve güncelle"],
        cancelId: 0,
        defaultId: 0,
      });
      if (response === 1) autoUpdater.quitAndInstall();
    } finally {
      busy = false;
    }
  };
  autoUpdater.on("error", () =>
    finish("Güncelleme indirilemedi veya imzası doğrulanamadı."),
  );
  autoUpdater.on("update-available", () => report("Güncelleme indiriliyor…"));
  autoUpdater.on("update-not-available", () => finish("Güncel · " + version));
  autoUpdater.on("update-downloaded", () => {
    ready = true;
    finish("Güncelleme kuruluma hazır");
    restart().catch(() => {});
  });
  async function check() {
    if (ready) return restart();
    if (checking) return;
    checking = true;
    report("Sürüm denetleniyor…");
    try {
      const res = await net.fetch(
        "https://api.github.com/repos/" + repo + "/releases/latest",
        { cache: "no-store", signal: AbortSignal.timeout(20000) },
      );
      if (res.status === 404)
        return finish(
          "GpCode " + version + " · Henüz kararlı sürüm yayımlanmadı",
        );
      if (!res.ok) throw Error("release");
      const { tag_name, assets } = await res.json();
      const next = tag_name.replace(/^v/, "");
      const { feed, zip, channel, map } = names(arch, next);
      if (next.localeCompare(version, "en", { numeric: true }) <= 0)
        return finish("Güncel · " + version);
      if (!app.isPackaged || !signed(app))
        return finish(
          "v" + next + " hazır. İlk imzalı sürümü GitHub’dan elle yükleyin.",
        );
      if (
        tag_name !== "v" + next ||
        !(differential ? [channel, map, zip] : [feed, zip]).every((name) =>
          assets.some((a) => a.name === name),
        )
      )
        return finish(
          "v" + next + " için bu Mac’in güncelleme dosyaları eksik.",
        );
      if (differential) {
        autoUpdater.setFeedURL({
          provider: "generic",
          url: releases + "/download/" + tag_name + "/",
          channel: "gpcode-" + arch,
          useMultipleRangeRequest: false,
        });
        const result = await autoUpdater.checkForUpdates();
        if (!result?.isUpdateAvailable) return finish("Güncel · " + version);
        if (
          result.updateInfo.version !== next ||
          result.updateInfo.files?.length !== 1 ||
          result.updateInfo.files[0].url !== zip
        )
          throw Error("Unexpected update");
        await require("./delta")
          .seed(app, autoUpdater)
          .catch(() => {});
        await autoUpdater.downloadUpdate();
        return;
      }
      autoUpdater.setFeedURL({
        url: releases + "/download/" + tag_name + "/" + feed,
        serverType: "json",
      });
      autoUpdater.checkForUpdates();
    } catch {
      finish("Güncelleme denetlenemedi. Bağlantıyı kontrol edin.");
    }
  }
  win.webContents.once("did-finish-load", () => check().catch(() => {}));
  const timer = setInterval(() => {
    if (!ready) check().catch(() => {});
  }, 6 * 3600000);
  win.once("closed", () => clearInterval(timer));
  return (op) => {
    if (op === "releases") return shell.openExternal(releases);
    if (op === "install" || ready) return restart();
    if (op === "menu") {
      if (checking)
        return dialog.showMessageBox(win, {
          message: "Güncelleme denetimi veya indirme devam ediyor.",
        });
      manual = true;
    }
    return check();
  };
}
function verify(app) {
  if (process.platform !== "darwin") return false;
  const path = require("node:path"),
    exec = require("node:child_process").execFileSync;
  try {
    const bundle = path.resolve(app.getPath("exe"), "../../..");
    exec(
      "/usr/bin/codesign",
      [
        "--verify",
        "--strict",
        "-R=anchor apple generic and certificate leaf[field.1.2.840.113635.100.6.1.13] exists",
        bundle,
      ],
      { stdio: "ignore" },
    );
    return true;
  } catch {
    return false;
  }
}
module.exports = { updates, names, manifest, repo };
