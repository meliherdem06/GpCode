const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("gp", {
  send: (op, data) => ipcRenderer.invoke("command", op, data),
  codex: (fn) => ipcRenderer.on("codex", (_, id, state) => fn(id, state)),
  terminal: (fn) => ipcRenderer.on("terminal", (_, ...args) => fn(...args)),
  phone: (fn) => ipcRenderer.on("phone", (_, value) => fn(value)),
  address: (fn) => ipcRenderer.on("address", (_, url) => fn(url)),
  upgrade: (fn) => ipcRenderer.on("upgrade", (_, msg) => fn(msg)),
  listen: (fn) => ipcRenderer.on("state", (_, state) => fn(state)),
});
