const { contextBridge, ipcRenderer } = require("electron");
if (process.isMainFrame)
  contextBridge.exposeInMainWorld("gpWorkspace", {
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
