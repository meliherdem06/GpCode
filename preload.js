const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("gp", {
  send: (op, data) => ipcRenderer.invoke("command", op, data),
  codex: (fn) => ipcRenderer.on("codex", (_, id, state) => fn(id, state)),
  listen: (fn) => ipcRenderer.on("state", (_, state) => fn(state)),
});
