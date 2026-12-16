// macOS owns both permissions. Opening Settings never grants a window.
function windowAccess({
  mac,
  systemPreferences: prefs,
  desktopCapturer,
  dialog,
  shell,
  win,
}) {
  const screen = () =>
    !mac || prefs.getMediaAccessStatus("screen") === "granted";
  const trusted = () => !mac || prefs.isTrustedAccessibilityClient(false);
  const allowed = () => screen() && trusted();
  const open = (screenRecording) =>
    shell.openExternal(
      "x-apple.systempreferences:com.apple.preference.security?Privacy_" +
        (screenRecording ? "ScreenCapture" : "Accessibility"),
    );
  async function sources() {
    if (
      !screen() &&
      prefs.getMediaAccessStatus("screen") === "not-determined"
    ) {
      // Electron requests Screen Recording on the first actual capture.
      try {
        await desktopCapturer.getSources({
          types: ["window"],
          thumbnailSize: { width: 1, height: 1 },
        });
      } catch (err) {
        if (screen()) throw err;
      }
    }
    if (mac && screen() && !trusted()) prefs.isTrustedAccessibilityClient(true);
    if (!allowed()) {
      const capture = !screen();
      const { response } = await dialog.showMessageBox(win, {
        type: "info",
        message: capture
          ? "Ekran Kaydı izni gerekli"
          : "Erişilebilirlik izni gerekli",
        detail: capture
          ? "GpCode’un seçtiğin pencereyi görebilmesi için Gizlilik ve Güvenlik bölümünde ekran kaydına izin ver. macOS isterse uygulamayı yeniden başlat."
          : "GpCode’un seçtiğin pencerede tıklayıp yazabilmesi için Erişilebilirlik bölümünde izin ver. Ardından Pencere paylaş’ı tekrar seç.",
        buttons: ["Vazgeç", "Sistem Ayarları’nı aç"],
        cancelId: 0,
        defaultId: 1,
      });
      if (response === 1) await open(capture);
      return null;
    }
    return desktopCapturer.getSources({
      types: ["window"],
      thumbnailSize: { width: 0, height: 0 },
    });
  }
  return { sources, allowed, open };
}
module.exports = { windowAccess };
