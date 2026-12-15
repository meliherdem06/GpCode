const { contextBridge, ipcRenderer } = require("electron");
if (process.isMainFrame)
  contextBridge.exposeInMainWorld("gpWorkspace", {
    openExternal: (url) => ipcRenderer.invoke("gp:open-external", url),
    checkForUpdates: () => ipcRenderer.invoke("gp:check-for-updates"),
    ...(process.platform === "darwin"
      ? {
          recoverSimulator: (id) => ipcRenderer.invoke("gp:recover-sim", id),
          simulatorFrame: (id) => ipcRenderer.invoke("gp:sim-frame", id),
          isAppleProject: (cwd) => ipcRenderer.invoke("gp:apple-project", cwd),
        }
      : {
          isAndroidProject: (cwd) =>
            ipcRenderer.invoke("gp:android-project", cwd),
        }),
  });

// The sandboxed preload owns the button. The page never receives an IPC event
// or installer URL. Installation still requires the native confirmation dialog.
if (process.isMainFrame) {
  let latest;
  const button = document.createElement("button");
  button.type = "button";
  button.id = "gpcode-update";
  button.style.cssText =
    "width:100%;padding:8px 10px;text-align:left;border-radius:8px;background:var(--sidebar-accent,#2545ae);color:var(--sidebar-foreground,white);font:inherit;font-size:13px;cursor:pointer;overflow-wrap:anywhere";
  button.setAttribute("aria-live", "polite");
  button.onclick = () =>
    ipcRenderer.invoke("gp:check-for-updates").catch(() => {});
  const observer = new MutationObserver(render);
  function render() {
    if (!latest) return;
    const footer = document.querySelector('[data-sidebar="footer"]');
    if (!footer) return;
    const { next, ready, failed, msg, percent } = latest;
    const tr = document.documentElement.lang.startsWith("tr");
    const action = failed
      ? tr
        ? "Tekrar dene"
        : "Retry"
      : ready
        ? tr
          ? "Yükle"
          : "Install"
        : (tr ? "İndiriliyor" : "Downloading") +
          (Number.isFinite(percent) ? " " + percent + "%" : "…");
    const label = (tr ? "1 yeni güncelleme" : "1 new update") + " · " + action;
    if (button.textContent !== label) button.textContent = label;
    button.title = "GpCode " + next + " · " + msg;
    if (button.parentElement !== footer) footer.prepend(button);
  }
  ipcRenderer.on("upgrade", (_, event) => {
    latest = event.next ? event : null;
    if (!latest) {
      observer.disconnect();
      button.remove();
      return;
    }
    observer.observe(document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["lang"],
    });
    render();
  });
}
