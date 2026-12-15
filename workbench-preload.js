const { contextBridge, ipcRenderer } = require("electron");
if (process.isMainFrame)
  contextBridge.exposeInMainWorld("gpWorkspace", {
    simulatorFrame: (id) => ipcRenderer.invoke("gp:sim-frame", id),
    isAppleProject: (cwd) => ipcRenderer.invoke("gp:apple-project", cwd),
  });
