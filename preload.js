const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("gp", {
  send: (op, data) => ipcRenderer.invoke("command", op, data),
  codex: (fn) => ipcRenderer.on("codex", (_, id, state) => fn(id, state)),
  terminal: (fn) => ipcRenderer.on("terminal", (_, ...args) => fn(...args)),
  listen: (fn) => ipcRenderer.on("state", (_, state) => fn(state)),
});
