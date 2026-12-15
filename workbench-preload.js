const { contextBridge, ipcRenderer } = require("electron");
if (process.isMainFrame)
  contextBridge.exposeInMainWorld("gpWorkspace", {
    recoverSimulator: (id) => ipcRenderer.invoke("gp:recover-sim", id),
    simulatorFrame: (id) => ipcRenderer.invoke("gp:sim-frame", id),
    isAppleProject: (cwd) => ipcRenderer.invoke("gp:apple-project", cwd),
  });
