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
      if (op === "releases") return shell.openExternal(releases);
      if (win.isDestroyed()) return;
      const message = "GpCode güncellemelerini Microsoft Store üzerinden alabilirsiniz.";
      if (op === "menu") return dialog.showMessageBox(win, { message });
      win.webContents.send("upgrade", { msg: message, ready: false });
    };
  }
  updater ??= require("electron-updater").autoUpdater;
  let manual = false,
    ready = false,
    busy = false,
    dialogOpen = false;
  const show = (msg) => {
    if (!win.isDestroyed()) win.webContents.send("upgrade", { msg, ready });
  };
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
      if (response === 1) updater.quitAndInstall(false, true);
    } finally {
      dialogOpen = false;
    }
  };
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = false;
  updater.allowPrerelease = false;
  updater.on("update-not-available", () =>
    finish("Güncel · " + app.getVersion()),
  );
  updater.on("update-available", (info) =>
    show("İndiriliyor · " + info.version),
  );
  updater.on("download-progress", (progress) =>
    show("İndiriliyor · %" + Math.round(progress.percent)),
  );
  updater.on("update-downloaded", () => {
    ready = true;
    finish("Kuruluma hazır");
    install().catch(() => {});
  });
  const failure = () =>
    finish(
      "Güncelleme alınamadı. GitHub sürümlerini ve bağlantıyı kontrol edin.",
    );
  updater.on("error", failure);
  async function check() {
    if (busy || ready) return;
    if (!app.isPackaged)
      return show("Otomatik güncelleme kurulu Windows sürümünde çalışır.");
    busy = true;
    show("Güncelleme aranıyor…");
    try {
      await updater.checkForUpdates();
    } catch {
      failure();
    }
  }
  win.webContents.once("did-finish-load", check);
  const timer = setInterval(check, 6 * 3600000);
  win.once("closed", () => clearInterval(timer));
  return (op) => {
    if (op === "releases") return shell.openExternal(releases);
    if (op === "install" || ready) return install();
    if (op === "menu") {
      if (busy)
        return dialog.showMessageBox(win, {
          message: "Güncelleme denetimi veya indirme devam ediyor.",
        });
      manual = true;
    }
    return check();
  };
}
module.exports = { updates };
