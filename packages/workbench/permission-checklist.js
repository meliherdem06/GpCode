const path = require("node:path");

function createChecklist({
  BrowserWindow,
  ipcMain,
  win,
  access,
  onSelect,
  isTurkish,
  revoke,
}) {
  let panel;
  return function show() {
    if (panel) return panel.focus();
    panel = new BrowserWindow({
      parent: win,
      modal: true,
      width: 480,
      height: 420,
      resizable: false,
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
    const web = panel.webContents;
    web.setWindowOpenHandler(() => ({ action: "deny" }));
    web.on("will-navigate", (event) => event.preventDefault());
    ipcMain.handle("gp:permissions", async (event, action) => {
      if (event.sender !== web || event.senderFrame !== web.mainFrame)
        throw Error("Forbidden");
      switch (action) {
        case "screen":
        case "accessibility":
          access.request(action);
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
      if (!access.allowed()) revoke();
      return { ...access.status(), tr: isTurkish() };
    });
    panel.once("closed", () => {
      ipcMain.removeHandler("gp:permissions");
      panel = null;
      if (select && !win.isDestroyed()) onSelect();
    });
    panel.once("ready-to-show", () => panel?.show());
    panel.loadFile(path.join(__dirname, "permissions.html")).catch((error) => {
      console.error(error);
      panel?.close();
    });
  };
}
module.exports = { createChecklist };
