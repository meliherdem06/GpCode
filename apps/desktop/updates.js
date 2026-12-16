const {
  status,
  failureMessage,
  progressInfo,
  installReceipt,
} = require("./update-status");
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
function updates(
  win,
  api = require("electron"),
  signed = verifyAsync,
  macUpdater,
) {
  if (process.platform === "win32" && api === require("electron"))
    return require("../../platforms/windows/updates").updates(win, api);
  const { app, dialog, net, shell } = api;
  const differential =
    Boolean(macUpdater) ||
    (process.platform === "darwin" &&
      app.isPackaged &&
      api === require("electron"));
  // Do not load the updater dependency graph on the first window's critical path.
  let autoUpdater;
  function initialize() {
    if (autoUpdater) return;
    autoUpdater = differential
      ? macUpdater || require("./delta").createUpdater(net)
      : api.autoUpdater;
    if (differential) {
      autoUpdater.autoInstallOnAppQuit = false;
      autoUpdater.autoDownload = false;
      autoUpdater.allowDowngrade = false;
    }
    bindEvents();
  }
  const version = app.getVersion(),
    arch = process.arch;
  let checking = false,
    ready = false,
    busy = false;
  let manual = false;
  const publish = status(win, version);
  const beta = require("./beta").betaChannel(win,api,publish);
  const native = differential ? api.autoUpdater : null;
  const receipt = native && app.getPath ? installReceipt(app, arch) : null;
  let authorized = false,
    stagingTimer,
    stageComplete;
  function stageUnavailable() {
    fail(Error("staging unavailable"));
  }
  function clearStage() {
    clearTimeout(stagingTimer);
    if (stageComplete) {
      native.removeListener("update-downloaded", stageComplete);
      native.removeListener("update-not-available", stageUnavailable);
    }
    stageComplete = undefined;
  }
  let pending,
    failed = false,
    downloading = false;
  const report = (msg, phase, progress) =>
    publish(msg, ready, pending, failed, phase, progress);
  const finish = (msg) => {
    checking = false;
    report(msg);
    if (manual && !ready && !win.isDestroyed())
      dialog.showMessageBox(win, { message: msg }).catch(() => {});
    manual = false;
  };
  async function confirmInstall(downloaded) {
    const { response } = await dialog.showMessageBox(win, {
      message: "GpCode " + version + " → " + pending,
      detail:
        (downloaded
          ? "Paket indirildi."
          : "İndirme bitince güncelleme otomatik kurulacak.") +
        " GpCode yeniden başlatılacak ve çalışan görevler duracak. Önce dosyalarınızı kaydedin.",
      buttons: [
        "Daha sonra",
        downloaded ? "Yeniden başlat ve güncelle" : "İndir ve kur",
      ],
      cancelId: 0,
      defaultId: 0,
    });
    return response === 1;
  }
  const restart = async () => {
    if (!ready || busy || win.isDestroyed()) return;
    busy = true;
    try {
      if (!authorized && !(await confirmInstall(true))) return;
      if (!ready || win.isDestroyed()) return;
      manual = true;
      ready = false;
      report("Kurulum paketi doğrulanıyor…", "installing");
      if (!native) return autoUpdater.quitAndInstall();
      // MacUpdater's event only means its local ZIP server is listening.
      // Squirrel must finish verifying and staging the signed application.
      stageComplete = () => {
        clearStage();
        try {
          receipt?.write(pending);
          report(
            "Güncelleme kuruluyor. GpCode yeniden başlatılıyor…",
            "installing",
          );
          native.quitAndInstall();
        } catch (error) {
          fail(error);
        }
      };
      native.once("update-downloaded", stageComplete);
      native.once("update-not-available", stageUnavailable);
      stagingTimer = setTimeout(
        () => fail(Error("staging timeout")),
        5 * 60000,
      );
      stagingTimer.unref?.();
      native.checkForUpdates();
    } finally {
      authorized = false;
      if (ready) busy = false;
    }
  };
  const fail = (err) => {
    if (failed) return;
    clearStage();
    if (busy) {
      try {
        receipt?.clear();
      } catch {}
    }
    authorized = busy = ready = false;
    failed = true;
    finish(failureMessage(err));
  };
  function bindEvents() {
    autoUpdater.on("error", (err) => {
      // downloadUpdate rejects as well. Let the caller handle a full retry.
      if (!downloading || stageComplete) fail(err);
    });
    autoUpdater.on("update-available", () =>
      report("Güncelleme bulundu", "available"),
    );
    autoUpdater.on("download-progress", (event) => {
      const progress = progressInfo(event);
      if (event.deltaOnly) {
        if (progress.percent === 100)
          return report("Güncelleme paketi doğrulanıyor…", "preparing");
        progress.deltaOnly = true;
      }
      report(
        progress.percent == null
          ? "İndiriliyor…"
          : "İndiriliyor · %" + progress.percent,
        "downloading",
        progress,
      );
    });
    autoUpdater.on("update-not-available", () => {
      if (!differential) finish("Güncelleme paketi kullanılamıyor.");
    });
    autoUpdater.on("update-downloaded", (event) => {
      if (!pending || failed || stageComplete || ready || !checking) return;
      if (event?.version && event.version !== pending)
        return fail(Error("Unexpected update"));
      const shouldInstall = !busy && (authorized || manual);
      ready = true;
      finish("Paket indirildi");
      if (shouldInstall) restart().catch(fail);
    });
  }
  async function check() {
    if (beta.enabled) return beta.check();
    if (ready) return;
    if (checking || busy) return;
    checking = true;
    failed = false;
    pending = undefined;
    report("Sürüm denetleniyor…", "checking");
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
      if (!app.isPackaged || !(await signed(app))) {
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
      initialize();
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
        if (!result?.isUpdateAvailable) throw Error("Update feed mismatch");
        if (
          result.updateInfo.version !== next ||
          result.updateInfo.files?.length !== 1 ||
          result.updateInfo.files[0].url !== zip ||
          result.updateInfo.files[0].sha512 !== data.sha512
        )
          throw Error("Unexpected update");
        if (manual) {
          authorized = await confirmInstall(false);
          if (!authorized || win.isDestroyed()) {
            manual = false;
            checking = false;
            return report("Güncelleme mevcut", "available");
          }
        }
        downloading = true;
        try {
          const delta = require("./delta");
          const hasCache =
            typeof autoUpdater.getOrCreateDownloadHelper === "function";
          autoUpdater.disableDifferentialDownload = false;
          try {
            if (hasCache) {
              report("Yüklü sürüm kontrol ediliyor…", "preparing");
              await delta.seed(app, autoUpdater, undefined, async () => {
                const current = names(arch, version);
                const response = await net.fetch(
                  releases + "/download/v" + version + "/" + current.channel,
                  {
                    cache: "no-store",
                    signal: AbortSignal.timeout(10000),
                  },
                );
                if (!response.ok) return;
                const old = await response.json();
                if (old.version === version && old.path === current.zip)
                  return old.sha512;
              });
            }
            report("Değişiklikler indiriliyor…", "downloading");
            await autoUpdater.downloadUpdate();
            if (hasCache) {
              const { cacheDir } =
                await autoUpdater.getOrCreateDownloadHelper();
              await delta
                .remember(cacheDir, next, data.sha512)
                .catch(() =>
                  console.warn(
                    "Güncelleme önbelleği sonraki denemede yeniden oluşturulacak.",
                  ),
                );
            }
          } catch (error) {
            if (
              failed ||
              /signature|code.?sign|sha512|checksum|digest|ENOSPC|EACCES|EPERM|cancelled|abort/i.test(
                String(error),
              )
            )
              throw error;
            if (!manual || win.isDestroyed()) {
              failed = true;
              authorized = false;
              return finish(
                "Fark güncellemesi alınamadı. Tam paket indirilmedi. Tekrar deneyin.",
              );
            }
            const size = result.updateInfo.files[0].size;
            const { response } = await dialog.showMessageBox(win, {
              message: "Yalnızca değişen bölümler indirilemedi.",
              detail:
                "Tam paket" +
                (size ? " (" + Math.ceil(size / 1e6) + " MB)" : "") +
                " indirilip doğrulandıktan sonra GpCode yeniden başlatılacak. Çalışmalarınızı kaydedin.",
              buttons: ["Vazgeç", "Tam paketi indir ve kur"],
              cancelId: 0,
              defaultId: 0,
            });
            if (response !== 1 || win.isDestroyed()) {
              manual = authorized = checking = false;
              return report("Güncelleme mevcut", "available");
            }
            authorized = true;
            report("Tam paket indiriliyor…", "downloading");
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
  win.webContents.once("did-finish-load", async () => {
    try {
      const result = receipt?.read();
      if (result) {
        await dialog.showMessageBox(win, { message: result });
        initialize();
        if (typeof autoUpdater.getOrCreateDownloadHelper === "function")
          await require("./delta").cleanInstalled(
            app,
            autoUpdater,
            names(arch, version).zip,
          );
      }
    } catch (error) {
      console.warn("Güncelleme sonucu okunamadı", error.message);
    }
    if (!win.isDestroyed()) check().catch(fail);
  });
  const timer = setInterval(() => {
    if (!ready) check().catch(() => {});
  }, 6 * 3600000);
  win.once("closed", () => {
    clearInterval(timer);
    clearStage();
  });
  return (op) => {
    if (typeof op==="string" && (op.startsWith("beta-") || (beta.enabled && op==="menu"))) {
      const state=beta.action(op,checking || busy || ready);
      if (op==="menu" && !state.downloaded) return beta.check();
      if (op==="beta-off") void check();
      return state;
    }
    if (op === "releases") return shell.openExternal(releases);
    if (busy) return;
    if (op === "install" || ready) return restart().catch(fail);
    if (op === "menu") {
      manual = true;
      if (checking && downloading && !authorized) {
        // A background download may finish while the dialog is open.
        busy = true;
        return confirmInstall(false)
          .then((approved) => {
            busy = false;
            manual = false;
            if (failed || !approved || win.isDestroyed()) return;
            authorized = true;
            if (ready) return restart();
          })
          .catch(fail);
      }
    }
    return check();
  };
}
function signatureArgs(app) {
  return [
    "--verify",
    "--strict",
    "-R=anchor apple generic and certificate leaf[field.1.2.840.113635.100.6.1.13] exists",
    require("node:path").resolve(app.getPath("exe"), "../../.."),
  ];
}
async function verifyAsync(app) {
  if (process.platform !== "darwin") return false;
  try {
    const run = require("node:util").promisify(
      require("node:child_process").execFile,
    );
    await run("/usr/bin/codesign", signatureArgs(app), { timeout: 120000 });
    return true;
  } catch {
    return false;
  }
}
// Used synchronously by the release worker when checking the extracted ZIP.
function verify(app) {
  if (process.platform !== "darwin") return false;
  try {
    require("node:child_process").execFileSync(
      "/usr/bin/codesign",
      signatureArgs(app),
      { stdio: "ignore" },
    );
    return true;
  } catch {
    return false;
  }
}
module.exports = { updates, names, manifest, repo, verify };
