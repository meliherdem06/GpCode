const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("gp", {
  send: (op, data) => ipcRenderer.invoke("command", op, data),
  listen: (fn) => ipcRenderer.on("state", (_, state) => fn(state)),
});
