// macOS owns both permissions. Opening Settings never grants a window.
function windowAccess({
  mac,
  systemPreferences: prefs,
  desktopCapturer,
  requestScreen,
  application,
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
  async function request(kind) {
    if (!mac) return;
    if (kind === "screen" && !screen()) {
      let granted;
      try { granted=requestScreen(); } catch { granted=false; }
      // Run the fallback in Electron's main process. Discard source metadata;
      // no thumbnails, audio, streaming or assistant session are requested.
      if(granted===false && !screen()) {
        try {
          await desktopCapturer.getSources({types:["screen"],thumbnailSize:{width:0,height:0},fetchWindowIcons:false});
        } catch { /* A previous denial requires a change in System Settings. */ }
        if(!screen()) await open(true);
      }
    }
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
  function reveal() {
    if(mac && application) shell.showItemInFolder(application);
  }
  return { sources, allowed, open, request, status, reveal, application };
}
module.exports = { windowAccess };
