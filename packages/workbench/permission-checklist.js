const path = require("node:path");

function createChecklist({
  BrowserWindow,
  ipcMain,
  win,
  access,
  onSelect, restart, probeScreen,
  isTurkish,
  revoke,
}) {
  let panel;
  return function show(initial) {
    if (panel) return panel.focus();
    panel = new BrowserWindow({
      parent: win,
      modal: true,
      width: 480,
      height: 555,
      resizable: true,
      title: "GpCode",
      show: false,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, "permission-preload.js"),
      },
    });
    let select = false;
    let watching = false, checking = false;
    const current = panel;
    const monitor = setInterval(async () => {
      if (!watching || checking || !restart) return;
      checking = true;
      try {
        if (access.status().screen || await probeScreen?.()) {
          if (panel === current && watching) {
            watching = false;
            restart();
          }
        }
      } catch { /* The manual relaunch button stays available. */ }
      finally { checking = false; }
    },1500);
    monitor.unref();
    const web = panel.webContents;
    web.setWindowOpenHandler(() => ({ action: "deny" }));
    web.on("will-navigate", (event) => event.preventDefault());
    ipcMain.handle("gp:permissions", async (event, action) => {
      if (event.sender !== web || event.senderFrame !== web.mainFrame)
        throw Error("Forbidden");
      if ((action === "screen" || action === "settings-screen") && !access.status().screen)
        watching = true;
      switch (action) {
        case "restart":
          if (watching && restart) { watching = false; restart(); return; }
          break;
        case "screen":
        case "accessibility":
          await access.request(action);
          break;
        case "reveal":
          access.reveal();
          break;
        case "settings-screen":
        case "settings-accessibility":
          await access.open(action === "settings-screen");
          break;
        case "select":
          if (access.allowed()) {
            select = true;
            panel.close();
            return;
          }
          break;
        case "status":
          break;
        default:
          throw Error("Unknown action");
      }
      if (watching && restart && access.status().screen) {
        watching = false;
        restart();
        return;
      }
      if (!access.allowed()) revoke();
      return { ...access.status(), application:access.application, tr: isTurkish() };
    });
    panel.once("closed", () => {
      clearInterval(monitor);
      ipcMain.removeHandler("gp:permissions");
      panel = null;
      if (select && !win.isDestroyed()) onSelect();
    });
    panel.once("ready-to-show", () => {
      if(panel!==current)return;
      panel.show();
      if(initial==="screen") web.send("gp:request-screen");
    });
    panel.loadFile(path.join(__dirname, "permissions.html")).catch((error) => {
      console.error(error);
      panel?.close();
    });
  };
}
module.exports = { createChecklist };
