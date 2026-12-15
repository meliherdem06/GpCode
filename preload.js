const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("gp", {
  send: (op, data) => ipcRenderer.invoke("command", op, data),
  quota: (fn) => ipcRenderer.on("quota", (_, message) => fn(message)),
  codex: (fn) => ipcRenderer.on("codex", (_, id, state) => fn(id, state)),
  terminal: (fn) => ipcRenderer.on("terminal", (_, ...args) => fn(...args)),
  phone: (fn) => ipcRenderer.on("phone", (_, value) => fn(value)),
  address: (fn) => ipcRenderer.on("address", (_, url) => fn(url)),
  dictation: (fn) => ipcRenderer.on("dictation", (_, m) => fn(m)),
  upgrade: (fn) => ipcRenderer.on("upgrade", (_, msg) => fn(msg)),
  listen: (fn) => ipcRenderer.on("state", (_, state) => fn(state)),
});
