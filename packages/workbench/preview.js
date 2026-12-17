const { randomUUID } = require("node:crypto");
function localURL(raw, engine) {
  const url = new URL(raw);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    !url.port ||
    url.username ||
    url.password ||
    url.port === new URL(engine).port
  )
    throw Error("url");
  return url;
}
// Executed only in an isolated world. Never collect text, input values or page HTML.
function inspect() {
  return new Promise((resolve) => {
    let hover;
    const box = document.createElement("div");
    box.style.cssText =
      "position:fixed;pointer-events:none;background:#448aff21;outline:2px solid #448aff;z-index:2147483647";
    document.documentElement.append(box);
    function move(e) {
      hover = e.target;
      const rect = hover.getBoundingClientRect();
      for (const k of ["top", "left", "width", "height"])
        box.style[k] = rect[k] + "px";
    }
    function end(e) {
      clearTimeout(timer);
      box.remove();
      window.removeEventListener("mousemove", move, true);
      window.removeEventListener("click", end, true);
      window.removeEventListener("keydown", key, true);
      if (!e) return resolve(null);
      e.preventDefault();
      e.stopImmediatePropagation();
      let el = e.target;
      const parts = [];
      while (el && parts.length < 7) {
        if (el.id) {
          parts.unshift("#" + CSS.escape(el.id));
          break;
        }
        const index = el.parentElement
          ? Array.prototype.indexOf.call(el.parentElement.children, el) + 1
          : 1;
        parts.unshift(CSS.escape(el.localName) + ":nth-child(" + index + ")");
        el = el.parentElement;
      }
      resolve(parts.join(" > ").slice(0, 400));
    }
    function key(e) {
      if (e.key === "Escape") end();
    }
    const timer = setTimeout(end, 30000);
    window.addEventListener("mousemove", move, true);
    window.addEventListener("click", end, true);
    window.addEventListener("keydown", key, true);
  });
}
function previewService(win, engine) {
  let view, owner;
  function close() {
    if (!view) return;
    win.contentView.removeChildView(view);
    if (!view.webContents.isDestroyed()) view.webContents.close();
    view = null;
  }
  win.once("close", close);
  win.webContents.on(
    "did-start-navigation",
    (_event, _url, sameDocument, mainFrame) => {
      if (mainFrame && !sameDocument) close();
    },
  );
  win.webContents.on("render-process-gone", close);
  function layout(bounds) {
    const [w, h] = win.getContentSize(),
      zoom = win.webContents.getZoomFactor();
    const [x, y, width, height] = ["x", "y", "width", "height"].map((k) =>
      Math.round(bounds[k] * zoom),
    );
    if (
      ![x, y, width, height].every(Number.isFinite) ||
      x < 0 ||
      y < 40 ||
      width < 20 ||
      height < 20 ||
      x + width > w + 1 ||
      y + height > h + 1
    ) {
      view.setVisible(false);
      return;
    }
    view.setBounds({ x, y, width, height });
    view.setVisible(true);
  }
  return async (action, { id, url, bounds } = {}) => {
    if (action === "open") {
      const target = localURL(url, engine());
      close();
      owner = id;
      const { WebContentsView, session } = require("electron");
      const isolated = session.fromPartition("gp-preview-" + randomUUID(), {
        cache: false,
      });
      isolated.setPermissionRequestHandler((w, p, cb) => cb(false));
      isolated.setPermissionCheckHandler(() => false);
      isolated.on("will-download", (e) => e.preventDefault());
      isolated.webRequest.onBeforeRequest((details, cb) => {
        const u = new URL(details.url);
        cb({
          cancel:
            !["blob:", "data:"].includes(u.protocol) &&
            u.origin.replace(/^ws/, "http") !== target.origin,
        });
      });
      view = new WebContentsView({
        webPreferences: {
          session: isolated,
          nodeIntegration: false,
          sandbox: true,
          contextIsolation: true,
          navigateOnDragDrop: false,
        },
      });
      const web = view.webContents;
      web.setWindowOpenHandler(() => ({ action: "deny" }));
      for (const event of ["will-navigate", "will-redirect"])
        web.on(event, (e, url) => {
          if (new URL(url).origin !== target.origin) e.preventDefault();
        });
      win.contentView.addChildView(view);
      layout(bounds);
      try {
        await web.loadURL(target.href);
      } catch (e) {
        if (view?.webContents === web) close();
        throw e;
      }
      return true;
    }
    if (!view || id !== owner) return null;
    if (action === "close") close();
    if (action === "layout") layout(bounds);
    if (action === "pick")
      return view.webContents.executeJavaScriptInIsolatedWorld(1007, [
        { code: "(" + inspect.toString() + ")()" },
      ]);
  };
}
module.exports = { localURL, inspect, previewService };
