const { URL } = require("node:url");
function safeAddress(address) {
  const u = new URL(address);
  if (!["http:", "https:"].includes(u.protocol) || u.username || u.password)
    throw Error("HTTP veya HTTPS adresi girin");
  return u.href;
}
function preview(win) {
  const { WebContentsView, session } = require("electron");
  const configured = new WeakSet();
  let view;
  const close = () => {
    if (!view) return;
    win.contentView.removeChildView(view);
    view.webContents.close({ waitForBeforeUnload: false });
    view = null;
  };
  win.on("close", close);
  return (op, data) => {
    if (op === "close") return close();
    if (!view && op !== "open") return;
    if (!view) {
      const isolated = session.fromPartition("gpcode-preview-" + data.id);
      if (!configured.has(isolated)) {
        configured.add(isolated);
        isolated.setPermissionRequestHandler((_wc, _permission, cb) =>
          cb(false),
        );
        isolated.setPermissionCheckHandler(() => false);
        isolated.on("will-download", (e) => e.preventDefault());
      }
      view = new WebContentsView({
        webPreferences: {
          session: isolated,
          sandbox: true,
          nodeIntegration: false,
          contextIsolation: true,
        },
      });
      win.contentView.addChildView(view);
      const wc = view.webContents;
      wc.setWindowOpenHandler(() => ({ action: "deny" }));
      for (const event of ["will-navigate", "will-redirect"])
        wc.on(event, (e, url) => {
          try {
            safeAddress(url);
          } catch {
            e.preventDefault();
          }
        });
      for (const event of ["did-navigate", "did-navigate-in-page"])
        wc.on(event, (_, url) => {
          if (!win.isDestroyed()) win.webContents.send("address", url);
        });
    }
    if (data.bounds) {
      const { x, y, width, height } = data.bounds;
      view.setBounds({
        x: Math.round(x),
        y: Math.round(y),
        width: Math.max(1, Math.floor(width)),
        height: Math.max(1, Math.floor(height)),
      });
    }
    const wc = view.webContents;
    if (op === "open") return wc.loadURL(safeAddress(data.url));
    if (op === "back" && wc.navigationHistory.canGoBack())
      wc.navigationHistory.goBack();
    if (op === "forward" && wc.navigationHistory.canGoForward())
      wc.navigationHistory.goForward();
    if (op === "find")
      return data.query
        ? wc.findInPage(data.query)
        : wc.stopFindInPage("clearSelection");
    if (op === "reload") wc.reload();
    if (op === "capture")
      return wc.capturePage().then((img) => img.toDataURL());
    if (op === "tools") wc.openDevTools({ mode: "detach" });
  };
}
module.exports = { preview, safeAddress };
