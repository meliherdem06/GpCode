// GpCode owns the window, Codex profiles and updates. The MIT upstream server
// owns threads, permissions, the right panel and the device tool sessions.
const fs = require("node:fs"),
  path = require("node:path"),
  net = require("node:net"),
  crypto = require("node:crypto"),
  { spawn } = require("node:child_process"),
  { setTimeout: delay } = require("node:timers/promises");
const nonce = () => crypto.randomBytes(32).toString("hex");
function prepare(base, resources, profiles) {
  const user = path.join(base, "userdata");
  fs.mkdirSync(user, { recursive: true, mode: 0o700 });
  const file = path.join(user, "settings.json");
  if (!fs.existsSync(file)) {
    const providerInstances = {};
    const home = path.join(base, "shared-codex");
    fs.mkdirSync(home, { recursive: true, mode: 0o700 });
    for (const p of profiles) {
      if (p.provider || !/^[0-9a-f-]{36}$/i.test(p.id)) continue;
      const previous = path.join(
        path.dirname(base),
        "codex",
        p.id,
        "auth.json",
      );
      if (!fs.lstatSync(previous, { throwIfNoEntry: false })?.isFile())
        continue;
      // T3 requires a fresh, per-account shadow. Never replace the old session,
      // follow a symlink, or merge credentials into the shared home.
      const shadowHomePath = path.join(base, "accounts", p.id);
      fs.mkdirSync(shadowHomePath, { recursive: true, mode: 0o700 });
      const auth = path.join(shadowHomePath, "auth.json");
      if (!fs.existsSync(auth))
        fs.writeFileSync(auth, fs.readFileSync(previous), {
          mode: 0o600,
          flag: "wx",
        });
      const key = Object.keys(providerInstances).length
        ? "gp-" + p.id
        : "codex";
      providerInstances[key] = {
        driver: "codex",
        enabled: true,
        displayName: p.label,
        config: { homePath: home, shadowHomePath },
      };
    }
    if (!providerInstances.codex)
      providerInstances.codex = {
        driver: "codex",
        enabled: true,
        config: { homePath: home },
      };
    fs.writeFileSync(
      file,
      JSON.stringify(
        {
          enableDeviceSupport: true,
          enableAgentDeviceAccess: true,
          deviceOnboardingCompleted: true,
          providerInstances,
        },
        null,
        2,
      ),
      { mode: 0o600, flag: "wx" },
    );
  }
  for (const [name, version, source] of [
    ["agent-device", "0.22.0", "node_modules/agent-device"],
    ["expo-device-hub", "0.26.1", "device-hub"],
  ]) {
    const dest = path.join(base, "tools", name, version),
      link = path.join(dest, "node_modules", name);
    const target = path.join(resources, "app", source);
    if (!fs.existsSync(path.join(target, "package.json")))
      throw Error(name + " paketi eksik.");
    fs.mkdirSync(path.dirname(link), { recursive: true, mode: 0o700 });
    const old = fs.lstatSync(link, { throwIfNoEntry: false });
    if (old?.isSymbolicLink() && fs.readlinkSync(link) !== target)
      fs.unlinkSync(link);
    if (!old || old.isSymbolicLink()) {
      if (!fs.existsSync(link)) fs.symlinkSync(target, link, "dir");
      fs.writeFileSync(path.join(dest, ".install-complete"), version + "\n");
    }
  }
}
async function portFor(base) {
  const saved = path.join(base, "port");
  const port = fs.existsSync(saved)
    ? Number(fs.readFileSync(saved, "utf8"))
    : 0;
  const listen = (p) =>
    new Promise((resolve, reject) => {
      const srv = net.createServer();
      srv.once("error", reject);
      srv.listen(p, "127.0.0.1", () => {
        const n = srv.address().port;
        srv.close(() => resolve(n));
      });
    });
  const chosen = await listen(port).catch(() => listen(0));
  fs.writeFileSync(saved, String(chosen));
  return chosen;
}
async function start({ resources, base, profiles = [], folder }) {
  prepare(base, resources, profiles);
  const port = await portFor(base),
    origin = "http://127.0.0.1:" + port;
  const secret = nonce(),
    credential = nonce();
  const cwd =
    folder && fs.existsSync(folder) ? folder : require("node:os").homedir();
  const env = {
    ...process.env,
    DO_NOT_TRACK: "1",
    T3CODE_HOME: base,
    T3CODE_AUTO_BOOTSTRAP_PROJECT_FROM_CWD: cwd === folder ? "true" : "false",
    PATH: [
      path.join(resources, "runtime/bin"),
      path.join(resources, "codex/bin"),
      path.join(resources, "codex/codex-path"),
      process.env.PATH,
      "/opt/homebrew/bin",
      "/usr/local/bin",
    ].join(":"),
  };
  for (const k of [
    "ELECTRON_RUN_AS_NODE",
    "VITE_DEV_SERVER_URL",
    "T3CODE_LAN",
    "T3CODE_TAILSCALE_SERVE",
    "T3CODE_CONNECT",
    "OPENAI_API_KEY",
    "CODEX_ACCESS_TOKEN",
    "CODEX_API_KEY",
    "CODEX_HOME",
  ])
    delete env[k];
  const child = spawn(
    path.join(resources, "workbench/t3"),
    ["--bootstrap-fd", "3"],
    { cwd, env, stdio: ["ignore", "ignore", "ignore", "pipe"] },
  );
  let failed;
  child.on("error", (e) => (failed = e));
  child.stdio[3].on("error", (e) => (failed = e));
  child.stdio[3].write(
    JSON.stringify({
      mode: "desktop",
      noBrowser: true,
      port,
      t3Home: base,
      host: "127.0.0.1",
      desktopBootstrapToken: credential,
      desktopReadinessSecret: secret,
      shellEnvironmentPrepared: true,
      tailscaleServeEnabled: false,
      tailscaleServePort: 443,
    }) + "\n",
  );
  const stop = () => {
    if (child.exitCode === null && !child.killed) {
      child.kill();
      setTimeout(() => {
        if (child.exitCode === null && !child.signalCode) child.kill("SIGKILL");
      }, 6000).unref();
    }
  };
  try {
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
      if (failed) throw failed;
      if (child.exitCode !== null || child.signalCode)
        throw Error(
          "Çalışma alanı başlatılamadı. " +
            (child.exitCode ?? child.signalCode),
        );
      const challenge = nonce();
      const proof = await fetch(
        origin + "/.well-known/t3/desktop-readiness?challenge=" + challenge,
        { signal: AbortSignal.timeout(1500), redirect: "error" },
      )
        .then((r) => (r.ok ? r.text() : null))
        .catch(() => null);
      if (!proof) {
        await delay(200);
        continue;
      }
      const expected = crypto
        .createHmac("sha256", secret)
        .update("t3-desktop-readiness:" + challenge)
        .digest("hex");
      if (proof.trim() !== expected)
        throw Error("Yerel sunucu kimliği doğrulanamadı.");
      const login = await fetch(origin + "/api/auth/browser-session", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: { "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify({ credential }),
      });
      const match = login.headers
        .getSetCookie()
        .map((line) => line.match(/^(t3_session[^=]*)=([^;]+)/))
        .find(Boolean);
      if (!login.ok || !match)
        throw Error("Yerel oturum açılamadı. " + login.status);
      return {
        child,
        origin,
        stop,
        cookie: {
          name: match[1],
          value: match[2],
          url: origin,
          path: "/",
          httpOnly: true,
          sameSite: "strict",
        },
      };
    }
    throw Error("Çalışma alanı zamanında yanıt vermedi.");
  } catch (e) {
    stop();
    throw e;
  }
}
async function isAppleProject(cwd) {
  if (typeof cwd !== "string" || !path.isAbsolute(cwd) || cwd.includes("\0"))
    return false;
  for (const dir of [cwd, path.join(cwd, "ios")]) {
    try {
      const files = await fs.promises.readdir(dir, { withFileTypes: true });
      if (
        files.some(
          (item) =>
            (item.isDirectory() &&
              /\.(xcodeproj|xcworkspace)$/i.test(item.name)) ||
            (item.isFile() && /\.storekit$/i.test(item.name)),
        )
      )
        return true;
    } catch {}
  }
  return false;
}
// Use only local CoreSimulator UUIDs. No device names, paths or extra flags.
function validSimulator(id) {
  return (
    typeof id === "string" &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)
  );
}
async function recoverSimulator(
  id,
  run = require("node:util").promisify(require("node:child_process").execFile),
) {
  if (!validSimulator(id)) return false;
  await run("/usr/bin/xcrun", ["simctl", "bootstatus", id, "-b"], {
    timeout: 180000,
  });
  return true;
}
async function simulatorFrame(id) {
  if (!validSimulator(id)) return null;
  const { stdout } = await require("node:util").promisify(
    require("node:child_process").execFile,
  )("/usr/bin/xcrun", ["simctl", "io", id, "screenshot", "--type=jpeg", "-"], {
    encoding: "buffer",
    timeout: 30000,
    maxBuffer: 16 * 1024 * 1024,
  });
  return stdout[0] === 255 && stdout[1] === 216
    ? "data:image/jpeg;base64," + stdout.toString("base64")
    : null;
}
async function launch(opts) {
  const {
    app,
    BrowserWindow,
    Menu,
    shell,
    dialog,
    ipcMain,
  } = require("electron");
  const win = new BrowserWindow({
    title: "GpCode",
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 580,
    backgroundColor: "#101010",
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      partition: "persist:gp-workbench",
      preload: path.join(__dirname, "workbench-preload.js"),
    },
  });
  const legacy = () => {
    app.relaunch({ args: ["--gp-archive"] });
    app.quit();
  };
  const update = require("./updates").updates(win);
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: "appMenu" },
      { role: "editMenu" },
      { role: "viewMenu" },
      {
        label: "GpCode",
        submenu: [
          { label: "Güncellemeleri denetle", click: () => update("menu") },
          { label: "Önceki sohbetler ve hesaplar", click: legacy },
          {
            label: "Açık kaynak bilgisi",
            click: () =>
              dialog.showMessageBox(win, {
                message: "GpCode",
                detail:
                  "Unofficial fork based on T3 Code. Not affiliated with or endorsed by T3 Tools, Inc. MIT © 2026 T3 Tools Inc.",
              }),
          },
        ],
      },
    ]),
  );
  let engine,
    closing = false;
  app.on("before-quit", () => {
    closing = true;
    engine?.stop();
  });
  win.on("closed", () => app.quit());
  const web = win.webContents;
  let recovering = false;
  ipcMain.handle("gp:recover-sim", async (event, id) => {
    if (
      recovering ||
      !engine ||
      event.sender !== web ||
      event.senderFrame !== web.mainFrame ||
      new URL(event.senderFrame.url).origin !== engine.origin ||
      !win.isVisible()
    )
      return false;
    recovering = true;
    try {
      return await recoverSimulator(id);
    } finally {
      recovering = false;
    }
  });
  let capturing = false;
  ipcMain.handle("gp:sim-frame", async (event, id) => {
    if (
      capturing ||
      !engine ||
      event.sender !== web ||
      event.senderFrame !== web.mainFrame ||
      new URL(event.senderFrame.url).origin !== engine.origin ||
      !win.isVisible()
    )
      return null;
    capturing = true;
    try {
      return await simulatorFrame(id);
    } finally {
      capturing = false;
    }
  });
  ipcMain.handle("gp:apple-project", (event, cwd) => {
    if (
      !engine ||
      event.sender !== web ||
      event.senderFrame !== web.mainFrame ||
      new URL(event.senderFrame.url).origin !== engine.origin
    )
      return false;
    return isAppleProject(cwd);
  });
  win.on("page-title-updated", (ev) => {
    ev.preventDefault();
    win.setTitle("GpCode");
  });
  const external = (url) => {
    if (
      /^https:\/\//i.test(url) ||
      /^http:\/\/(localhost|127\.0\.0\.1):\d+\//.test(url)
    )
      shell.openExternal(url).catch(() => {});
  };
  web.setWindowOpenHandler(({ url }) => {
    external(url);
    return { action: "deny" };
  });
  web.on("will-navigate", (ev, url) => {
    if (new URL(url).origin !== engine?.origin) {
      ev.preventDefault();
      external(url);
    }
  });
  try {
    engine = await start(opts);
    if (closing) {
      engine.stop();
      return;
    }
    engine.child.once("exit", () => {
      if (!closing && !win.isDestroyed()) {
        web.stop();
        win.loadURL("about:blank");
        dialog.showErrorBox(
          "GpCode",
          "Yerel sunucu kapandı. GpCode’u yeniden başlat.",
        );
      }
    });
    await web.session.cookies.set(engine.cookie);
    await win.loadURL(engine.origin);
  } catch (err) {
    engine?.stop();
    if (closing || win.isDestroyed()) return;
    const { response } = await dialog.showMessageBox(win, {
      message: "Çalışma alanı açılamadı",
      detail: err.message,
      buttons: ["Önceki sohbetleri aç", "Kapat"],
    });
    if (response === 0) legacy();
    else app.quit();
  }
}
module.exports = {
  start,
  prepare,
  launch,
  simulatorFrame,
  isAppleProject,
  recoverSimulator,
};
