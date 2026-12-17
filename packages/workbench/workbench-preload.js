const { contextBridge, ipcRenderer } = require("electron");
if (process.isMainFrame)
  contextBridge.exposeInMainWorld("gpWorkspace", {
    getPreferredSystemLanguages: () => {
      const prefix = "--gp-languages=";
      const arg = process.argv.find(value => value.startsWith(prefix));
      return arg ? JSON.parse(decodeURIComponent(arg.slice(prefix.length))) : [];
    },
    plugins: (provider, action, id) => ipcRenderer.invoke("gp:plugins", provider, action, id),
    preview:(action,data)=>ipcRenderer.invoke("gp:preview",action,data),
    teamGit: (action,data)=>ipcRenderer.invoke("gp:team-git",action,data),
    projectMap: folder=>ipcRenderer.invoke("gp:project-map",folder),
    captureArea: () => ipcRenderer.invoke("gp:capture-area"),
    openExternal: (url) => ipcRenderer.invoke("gp:open-external", url),
    checkForUpdates: () => ipcRenderer.invoke("gp:check-for-updates"),
    ...(process.platform === "darwin"
      ? {
          recoverSimulator: (id) => ipcRenderer.invoke("gp:recover-sim", id),
          simulatorFrame: (id) => ipcRenderer.invoke("gp:sim-frame", id),
          isAppleProject: (cwd) => ipcRenderer.invoke("gp:apple-project", cwd),
        }
      : {
          isAndroidProject: (cwd) =>
            ipcRenderer.invoke("gp:android-project", cwd),
        }),
  });

// Render in both surfaces. The settings dialog covers the sidebar, and can
// mount or unmount while a download is already in progress.
if (process.isMainFrame) {
  let latest;
  const sidebar = createNotice(true);
  const about = createNotice(false);
  // The transcript can mutate on every token. Watch only for a change of
  // host, a settings mount, or the user's language selection.
  const host =
    '[data-sidebar="footer"],[data-sidebar="sidebar"],#gpcode-update-status';
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "attributes") return render();
      if (
        record.removedNodes.length &&
        !sidebar.root.isConnected &&
        record.target.matches?.(host)
      )
        return render();
      for (const node of record.addedNodes)
        if (
          node.nodeType === 1 &&
          (node.matches(host) || node.querySelector(host))
        )
          return render();
    }
  });

  function createNotice(action) {
    const root = document.createElement(action ? "button" : "div");
    if (action) {
      root.type = "button";
      root.id = "gpcode-update";
      root.onclick = () =>
        ipcRenderer.invoke("gp:check-for-updates").catch(() => {});
    }
    root.style.cssText =
      "display:grid;gap:6px;width:100%;min-width:0;text-align:left;padding:10px 12px;border-radius:9px;background:var(--sidebar-accent,#2545ae);color:var(--sidebar-foreground,white);font:inherit;font-size:13px;overflow-wrap:anywhere";
    const label = document.createElement("span");
    label.setAttribute("role", "status");
    const progress = document.createElement("progress");
    progress.max = 100;
    progress.style.cssText = "width:100%;height:8px;accent-color:#538bff";
    root.append(label, progress);
    return { root, label, progress };
  }
  function render() {
    if (!latest) return;
    const {
      current,
      next,
      ready,
      failed,
      msg,
      phase,
      percent,
      deltaOnly,
      transferred,
      total,
    } = latest;
    const tr = document.documentElement.lang.startsWith("tr");
    const check = document.getElementById("gpcode-check-update");
    if (check) {
      const caption = failed
        ? "Tekrar dene"
        : ready
          ? "Yeniden başlat ve kur"
          : phase === "available"
            ? "İndir ve kur"
            : phase === "installing"
              ? "Kuruluyor…"
              : phase === "checking"
                ? "Denetleniyor…"
                : "Güncellemeleri denetle";
      if (check.textContent !== caption) check.textContent = caption;
      check.disabled = ["checking", "installing"].includes(phase);
    }
    const downloading = phase === "downloading";
    const active =
      downloading ||
      phase === "preparing" ||
      phase === "installing" ||
      phase === "checking";
    const version = next
      ? "GpCode " + (current ? current + " → " : "") + next + " · "
      : "";
    const mb = (n) =>
      (n / 1e6).toLocaleString(tr ? "tr" : "en", { maximumFractionDigits: 1 });
    const amount = total
      ? " · " + mb(transferred) + " / " + mb(total) + " MB"
      : "";
    const text =
      version +
      (deltaOnly ? (tr ? "Fark güncellemesi · " : "Delta update · ") : "") +
      (ready
        ? tr
          ? "Yükle"
          : "Install"
        : failed
          ? msg + (tr ? " · Tekrar dene" : " · Retry")
          : downloading && !tr
            ? "Downloading" + (percent == null ? "…" : " " + percent + "%")
            : msg) +
      amount;
    for (const [notice, parent] of [
      [
        sidebar,
        (next || failed || active) &&
          (document.querySelector('[data-sidebar="footer"]') ||
            document.querySelector('[data-sidebar="sidebar"]')),
      ],
      [about, document.getElementById("gpcode-update-status")],
    ]) {
      const { root, label, progress } = notice;
      if (!parent) {
        if (root.isConnected) root.remove();
        continue;
      }
      if (label.textContent !== text) label.textContent = text;
      progress.hidden = !active;
      progress.setAttribute(
        "aria-label",
        tr ? "Güncelleme ilerlemesi" : "Update progress",
      );
      if (downloading && Number.isFinite(percent)) progress.value = percent;
      else progress.removeAttribute("value");
      if (root.parentElement !== parent) parent.prepend(root);
    }
    sidebar.root.disabled = phase === "installing";
    sidebar.root.title = msg;
  }
  ipcRenderer.on("upgrade", (_, event) => {
    latest = event;
    if (!event.next && !event.failed && !event.phase) {
      observer.disconnect();
      render();
      return;
    }
    observer.observe(document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["lang"],
    });
    render();
  });
}

if (process.isMainFrame) {
  window.addEventListener("DOMContentLoaded", () => {
    const sync = () => ipcRenderer.send("gp:language", document.documentElement.lang.startsWith("tr"));
    new MutationObserver(sync).observe(document.documentElement, {attributeFilter:["lang"]});
    sync();
  }, {once:true});
  window.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.repeat || event.altKey || !event.shiftKey ||
        event.code !== "KeyY" || (process.platform === "darwin" ? !event.metaKey : !event.ctrlKey) ||
        localStorage.getItem("gp:snapshot") !== "1") return;
    event.preventDefault();
    void ipcRenderer.invoke("gp:capture-area");
  });
}
