const { contextBridge, ipcRenderer } = require("electron");
if (process.isMainFrame)
  contextBridge.exposeInMainWorld("gpWorkspace", {
    isAppleProject: (cwd) => ipcRenderer.invoke("gp:apple-project", cwd),
  });
