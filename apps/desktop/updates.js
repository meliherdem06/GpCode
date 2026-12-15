const { status, failureMessage } = require("./update-status");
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
function updates(win, api = require("electron"), signed = verify, macUpdater) {
  if (process.platform === "win32" && api === require("electron"))
    return require("../../platforms/windows/updates").updates(win, api);
  const { app, dialog, net, shell } = api;
  const differential =
    Boolean(macUpdater) ||
    (process.platform === "darwin" &&
      app.isPackaged &&
      api === require("electron"));
  const autoUpdater = differential
    ? macUpdater || new (require("electron-updater").MacUpdater)()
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
  const publish = status(win);
  let pending,
    failed = false,
    downloading = false;
  const report = (msg, percent) =>
    publish(msg, ready, pending, failed, percent);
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
      if (response === 1) {
        manual = true;
        autoUpdater.quitAndInstall();
      }
    } finally {
      busy = false;
    }
  };
  const fail = (err) => {
    if (failed) return;
    ready = false;
    failed = true;
    finish(failureMessage(err));
  };
  autoUpdater.on("error", (err) => {
    // downloadUpdate rejects as well. Let the caller handle a full retry.
    if (!downloading) fail(err);
  });
  autoUpdater.on("update-available", () => report("Güncelleme indiriliyor…"));
  autoUpdater.on("download-progress", ({ percent }) => {
    const progress = Math.round(percent);
    report("İndiriliyor · %" + progress, progress);
  });
  autoUpdater.on("update-not-available", () => {
    pending = undefined;
    finish("Güncel · " + version);
  });
  autoUpdater.on("update-downloaded", () => {
    ready = true;
    failed = false;
    finish("Güncelleme kuruluma hazır");
  });
  async function check() {
    if (ready) return;
    if (checking) return;
    checking = true;
    failed = false;
    report("Sürüm denetleniyor…");
    try {
      // Read a small, architecture-specific release asset. GitHub's anonymous
      // REST limit can be exhausted by other users behind the same address.
      const channel = "gpcode-" + arch;
      const endpoint = differential
        ? releases + "/latest/download/" + channel + "-mac.yml"
        : "https://api.github.com/repos/" + repo + "/releases/latest";
      const res = await net.fetch(endpoint, {
        cache: "no-store",
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw Error("Release HTTP " + res.status);
      const data = await res.json();
      const next = differential
        ? data.version
        : data.tag_name.replace(/^v/, "");
      const { feed, zip } = names(arch, next);
      const tag_name = "v" + next;
      if (next.localeCompare(version, "en", { numeric: true }) <= 0) {
        pending = undefined;
        return finish("Güncel · " + version);
      }
      pending = next;
      if (!app.isPackaged || !signed(app)) {
        failed = true;
        return finish(
          "v" + next + " hazır. İlk imzalı sürümü GitHub’dan elle yükleyin.",
        );
      }
      if (
        !differential &&
        (data.tag_name !== tag_name ||
          ![feed, zip].every((name) =>
            data.assets.some((a) => a.name === name),
          ))
      ) {
        failed = true;
        return finish(
          "v" + next + " için bu Mac’in güncelleme dosyaları eksik.",
        );
      }
      if (differential) {
        if (data.path !== zip || !data.sha512)
          throw Error("Invalid update metadata");
        if (/^\/Volumes\/|\/AppTranslocation\//.test(app.getPath("exe"))) {
          failed = true;
          return finish("GpCode’u Uygulamalar’a taşıyıp oradan yeniden açın.");
        }
        autoUpdater.setFeedURL({
          provider: "generic",
          url: releases + "/download/" + tag_name + "/",
          channel: "gpcode-" + arch,
          useMultipleRangeRequest: false,
        });
        const result = await autoUpdater.checkForUpdates();
        if (!result?.isUpdateAvailable) {
          pending = undefined;
          return finish("Güncel · " + version);
        }
        if (
          result.updateInfo.version !== next ||
          result.updateInfo.files?.length !== 1 ||
          result.updateInfo.files[0].url !== zip ||
          result.updateInfo.files[0].sha512 !== data.sha512
        )
          throw Error("Unexpected update");
        downloading = true;
        try {
          // Avoid rebuilding the installed app into a local ZIP at startup.
          // MacUpdater uses its previous verified ZIP when one is cached.
          autoUpdater.disableDifferentialDownload = false;
          try {
            await autoUpdater.downloadUpdate();
          } catch (error) {
            if (/signature|code.?sign|ENOSPC|EACCES|EPERM/i.test(String(error)))
              throw error;
            report("Tam paket indiriliyor…");
            autoUpdater.disableDifferentialDownload = true;
            await autoUpdater.downloadUpdate();
          }
        } finally {
          downloading = false;
        }
        return;
      }
      autoUpdater.setFeedURL({
        url: releases + "/download/" + tag_name + "/" + feed,
        serverType: "json",
      });
      autoUpdater.checkForUpdates();
    } catch (err) {
      fail(err);
    }
  }
  win.webContents.once("did-finish-load", () => check().catch(() => {}));
  const timer = setInterval(() => {
    if (!ready) check().catch(() => {});
  }, 6 * 3600000);
  win.once("closed", () => clearInterval(timer));
  return (op) => {
    if (op === "releases") return shell.openExternal(releases);
    if (op === "install" || ready) return restart().catch(fail);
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
module.exports = { updates, names, manifest, repo, verify };
