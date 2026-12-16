// macOS owns both permissions. Opening Settings never grants a window.
function windowAccess({
  mac,
  systemPreferences: prefs,
  desktopCapturer,
  requestScreen,
  shell,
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
  function status() {
    return { screen: screen(), accessibility: trusted() };
  }
  function request(kind) {
    if (!mac) return;
    if (kind === "screen" && !screen()) requestScreen();
    if (kind === "accessibility" && !trusted())
      prefs.isTrustedAccessibilityClient(true);
  }
  async function sources() {
    if (!allowed()) return null;
    return desktopCapturer.getSources({
      types: ["window"],
      thumbnailSize: { width: 0, height: 0 },
    });
  }
  return { sources, allowed, open, request, status };
}
module.exports = { windowAccess };
