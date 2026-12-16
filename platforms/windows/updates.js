function updates(
  win,
  api = require("electron"),
  updater,
  store = process.windowsStore,
) {
  const { app, shell, dialog } = api;
  const releases = "https://github.com/meliherdem06/GpCode/releases";
  if (store) {
    return (op) => {
      if (op?.startsWith("beta-")) return {available:false};
      if (op === "releases") return shell.openExternal(releases);
      if (win.isDestroyed()) return;
      const message =
        "GpCode güncellemelerini Microsoft Store üzerinden alabilirsiniz.";
      if (op === "menu") return dialog.showMessageBox(win, { message });
      win.webContents.send("upgrade", { msg: message, ready: false });
    };
  }
  updater ??= require("electron-updater").autoUpdater;
  const {
    status,
    failureMessage,
    progressInfo,
  } = require("../../apps/desktop/update-status");
  const publish = status(win, app.getVersion?.());
  const beta = require("../../apps/desktop/beta").betaChannel(win,api,publish);
  let pending,
    failed = false;
  let manual = false,
    ready = false,
    busy = false,
    dialogOpen = false;
  const show = (msg, phase, progress) =>
    publish(msg, ready, pending, failed, phase, progress);
  const finish = (msg) => {
    busy = false;
    show(msg);
    if (manual && !ready && !win.isDestroyed())
      dialog.showMessageBox(win, { message: msg }).catch(() => {});
    manual = false;
  };
  const install = async () => {
    if (!ready || dialogOpen || win.isDestroyed()) return;
    dialogOpen = true;
    try {
      const { response } = await dialog.showMessageBox(win, {
        message: "GpCode güncellemesi hazır",
        detail:
          "Yeniden başlatma açık terminalleri ve çalışan görevleri durdurur. Dosyalarınızı kaydedin.",
        buttons: ["Daha sonra", "Yeniden başlat ve güncelle"],
        defaultId: 0,
        cancelId: 0,
      });
      if (response === 1) {
        ready = false;
        busy = true;
        show("Kurulum başlatılıyor…", "installing");
        updater.quitAndInstall(false, true);
      }
    } finally {
      dialogOpen = false;
    }
  };
  // Use the release feed directly instead of relying on GitHub Atom parsing.
  updater.setFeedURL?.({
    provider: "generic",
    url: releases + "/latest/download/",
    useMultipleRangeRequest: false,
  });
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = false;
  updater.allowPrerelease = false;
  updater.on("update-not-available", () => {
    pending = undefined;
    finish("Güncel · " + app.getVersion());
  });
  updater.on("update-available", (info) => {
    pending = info.version;
    show("İndiriliyor · " + pending, "downloading");
  });
  updater.on("download-progress", (event) => {
    const progress = progressInfo(event);
    show(
      progress.percent == null
        ? "İndiriliyor…"
        : "İndiriliyor · %" + progress.percent,
      "downloading",
      progress,
    );
  });
  updater.on("update-downloaded", () => {
    const prompt = manual;
    ready = true;
    finish("Kuruluma hazır");
    if (prompt) install().catch(failure);
  });
  const failure = (error) => {
    if (failed) return;
    ready = false;
    failed = true;
    finish(failureMessage(error));
  };
  updater.on("error", failure);
  async function check() {
    if (beta.enabled) return beta.check();
    if (busy || ready) return;
    if (!app.isPackaged)
      return show("Otomatik güncelleme kurulu Windows sürümünde çalışır.");
    failed = false;
    busy = true;
    show("Güncelleme aranıyor…", "checking");
    try {
      const result = await updater.checkForUpdates();
      await result?.downloadPromise;
    } catch (error) {
      failure(error);
    }
  }
  win.webContents.once("did-finish-load", check);
  const timer = setInterval(check, 6 * 3600000);
  win.once("closed", () => clearInterval(timer));
  return (op) => {
    if (typeof op==="string" && (op.startsWith("beta-") || (beta.enabled && op==="menu"))) {
      const state=beta.action(op,busy || ready);
      if (op==="menu" && !state.downloaded) return beta.check();
      if (op==="beta-off") void check();
      return state;
    }
    if (op === "releases") return shell.openExternal(releases);
    if (op === "install" || ready) return install();
    if (op === "menu") manual = true;
    return check();
  };
}
module.exports = { updates };
