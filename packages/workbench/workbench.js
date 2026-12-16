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
      if (!fs.existsSync(link))
        fs.symlinkSync(
          target,
          link,
          process.platform === "win32" ? "junction" : "dir",
        );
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
function registerComputerUse(base) {
  const file = path.join(base, "userdata/settings.json");
  const settings = JSON.parse(fs.readFileSync(file, "utf8"));
  const servers = (settings.mcpServers ??= {});
  const previous = servers["gpcode-computer"];
  const url = "${GPCODE_COMPUTER_URL}";
  const authorization = "${GPCODE_COMPUTER_AUTHORIZATION}";
  if (
    previous?.transport?.url === url &&
    previous.transport.headers?.some(
      (header) =>
        header.name === "Authorization" &&
        (header.value === authorization || header.valueRedacted),
    )
  )
    return;
  servers["gpcode-computer"] = {
    enabled: previous?.enabled ?? true,
    transport: {
      type: "http",
      url,
      headers: [
        { name: "Authorization", value: authorization, sensitive: true },
      ],
    },
  };
  const temporary = `${file}.${process.pid}.computer`;
  try {
    fs.writeFileSync(temporary, JSON.stringify(settings, null, 2), {
      mode: 0o600,
    });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}
async function start({
  resources,
  base,
  profiles = [],
  folder,
  computerTransport,
}) {
  prepare(base, resources, profiles);
  if (computerTransport) {
    try {
      registerComputerUse(base);
    } catch (error) {
      console.error("Bilgisayar kullanımı kaydedilemedi:", error.message);
      computerTransport = undefined;
    }
  }
  const port = await portFor(base),
    origin = "http://127.0.0.1:" + port;
  const secret = nonce(),
    credential = nonce();
  const cwd =
    folder && fs.existsSync(folder) ? folder : require("node:os").homedir();
  const env = {
    ...process.env,
    DO_NOT_TRACK: "1",
    T3CODE_TELEMETRY_ENABLED: "false",
    T3CODE_HOME: base,
    T3CODE_AUTO_BOOTSTRAP_PROJECT_FROM_CWD: cwd === folder ? "true" : "false",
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
    "GPCODE_COMPUTER_URL",
    "GPCODE_COMPUTER_AUTHORIZATION",
  ])
    delete env[k];
  if (computerTransport) {
    env.GPCODE_COMPUTER_URL = computerTransport.url;
    env.GPCODE_COMPUTER_AUTHORIZATION = computerTransport.headers[0].value;
  }
  const launch = require("./runtime").launchOptions(resources, env);
  const child = spawn(launch.exe, ["--bootstrap-fd", String(launch.fd)], {
    cwd,
    env,
    windowsHide: true,
    stdio: launch.stdio,
  });
  let failed;
  child.on("error", (e) => (failed = e));
  child.stdio[launch.fd].on("error", (e) => (failed = e));
  child.stdio[launch.fd].write(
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
        computerUseRegistered: Boolean(computerTransport),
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
    desktopCapturer,
    systemPreferences,
  } = require("electron");
  const languages = app.getPreferredSystemLanguages().map(tag => tag.replaceAll("_", "-"));
  if (!languages.length) languages.push(app.getSystemLocale());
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
      additionalArguments: ["--gp-languages=" + encodeURIComponent(JSON.stringify(languages))],
      partition: "persist:gp-workbench",
      preload: path.join(__dirname, "workbench-preload.js"),
    },
  });
  const legacy = () => {
    app.relaunch({ args: ["--gp-archive"] });
    app.quit();
  };
  const update = require("../../apps/desktop/updates").updates(win);
  const { configureAbout, helpMenu } = require("../../apps/desktop/about");
  configureAbout(app);
  const windows = process.platform === "win32";
  const helper = path.join(
    opts.resources,
    windows ? "tools/GpComputerUse.exe" : "../Helpers/GpComputerUse",
  );
  let computer,
    selectingWindow = false;
  const access = require("./window-access").windowAccess({
    mac: process.platform === "darwin", systemPreferences, desktopCapturer, shell,
    application:app.isPackaged ? path.resolve(app.getPath("exe"),"../../..") : undefined,
    requestScreen: () => require(path.join(path.dirname(helper), "GpScreenAccess.node"))(),
  });
  win.on("focus", () => {
    if (!computer) return;
    if (computer.sharedWindow && !access.allowed()) computer.revoke();
    setMenu();
  });
  const askForWindow = async () => {
    if (selectingWindow || win.isDestroyed()) return;
    selectingWindow = true;
    try {
      if (!access.allowed()) return showPermissions();
      const sources = await access.sources();
      if (!sources || win.isDestroyed()) return;
      const choices = [];
      for (const source of sources) {
        const match = /^window:(\d+):\d+$/.exec(source.id);
        if (match && source.name)
          choices.push({ id: Number(match[1]), label: source.name });
      }
      if (!choices.length) throw Error("Paylaşmak istediğin pencereyi aç.");
      Menu.buildFromTemplate(
        choices.map(({ id, label }) => ({
          label,
          click: async () => {
            try {
              const { response } = await dialog.showMessageBox(win, {
                type: "question",
                message: `“${label}” penceresi paylaşılsın mı?`,
                detail:
                  "GpCode’daki ajanlar bu pencerenin görüntüsünü seçili model sağlayıcısına gönderebilir ve pencerenin erişilebilir denetimlerini kullanabilir. Paylaştıktan sonra pencereyi öne getir. Bilgisayar Kullanımı menüsünden paylaşımı durdurabilirsin.",
                buttons: ["Vazgeç", "Pencereyi paylaş"],
                defaultId: 0,
                cancelId: 0,
              });
              if (response !== 1 || win.isDestroyed()) return;
              if (!access.allowed()) throw Error("İzinler değişti. Pencereyi yeniden seç.");
              await computer.share(id, label);
              setMenu();
            } catch (error) {
              dialog.showErrorBox("Bilgisayar kullanımı", error.message);
            }
          },
        })),
      ).popup({ window: win });
    } catch (error) {
      dialog.showErrorBox("Bilgisayar kullanımı", error.message);
    } finally {
      selectingWindow = false;
    }
  };
  let turkish = /^tr(-|$)/i.test(languages[0]);
  const startDisplay = () => {
    if (!computer || win.isDestroyed()) return;
    if (!access.allowed()) return showPermissions();
    computer.shareDisplay(turkish ? "Ana ekran" : "Main display");
    setMenu();
  };
  let restarting = false;
  const restart = () => {
    if (restarting || closing) return;
    restarting = true;
    computer?.revoke();
    app.relaunch();
    app.quit();
  };
  const showPermissions = require("./permission-checklist").createChecklist({
    BrowserWindow, ipcMain, win, access,
    onSelect: startDisplay, restart,
    probeScreen: async () => {
      const {execFile} = require("node:child_process");
      return new Promise(resolve => {
        const task = execFile(helper, [], {timeout:3000}, (err,out) => {
          try {resolve(!err && JSON.parse(out).screen === true);}
          catch {resolve(false);}
        });
        task.stdin.on("error",()=>{});
        task.stdin.end(JSON.stringify({action:"permissions",window:0}));
      });
    },
    isTurkish: () => turkish,
    revoke: () => { if (computer?.sharedWindow) computer.revoke(); },
  });
  const stopKey = "Command+Shift+Escape";
  let stopRegistered = false;
  function unbindStop() {
    if (stopRegistered) require("electron").globalShortcut.unregister(stopKey);
    stopRegistered = false;
  }
  const setMenu = () => {
    if (!computer?.sharedWindow) unbindStop();
    else if (!windows && !stopRegistered) {
      stopRegistered = require("electron").globalShortcut.register(stopKey, () => {
        computer?.revoke();
        setMenu();
      });
    }
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        ...(windows ? [] : [{ role: "appMenu" }]),
        ...require("./native-menus").editingMenus(turkish),
        {
          label: "GpCode",
          submenu: [
            { label: "Güncellemeleri denetle", click: () => update("menu") },
            { label: "Önceki sohbetler ve hesaplar", click: legacy },
          ],
        },
        ...(computer
          ? [
              {
                label: (turkish ? "Bilgisayar Kullanımı" : "Computer Use") + (computer.sharedWindow ? " ●" : ""),
                submenu: [
                  ...(windows ? [] : [{
                    label: turkish ? "Masaüstünü aç (ana ekran ve uygulamalar)" : "Enable desktop access (main display and apps)",
                    click: startDisplay,
                  },{
                    label: turkish ? "İzin kontrol listesi…" : "Permission checklist…",
                    click: showPermissions,
                  }]),
                  { label: "Pencere paylaş…", click: askForWindow },
                  {
                    label: computer.sharedWindow
                      ? `Paylaşılıyor · ${computer.sharedWindow}`
                      : "Bilgisayar kullanımı kapalı",
                    enabled: false,
                  },
                  {
                    label: turkish ? "Paylaşımı durdur" : "Stop sharing",
                    accelerator: windows ? undefined : stopKey,
                    enabled: Boolean(computer.sharedWindow),
                    click: () => {
                      computer.revoke();
                      setMenu();
                    },
                  },
                  ...(windows ? [] : [
                    { type: "separator" },
                    { label: access.allowed() ? "İzinler hazır" : "İzin gerekli", enabled: false },
                    ...["Ekran Kaydı", "Erişilebilirlik"].map((name, index) => ({
                      label: name + " ayarları…",
                      click: () => index===0 && !access.status().screen ? showPermissions("screen") : access.open(index === 0).catch((error) =>
                        dialog.showErrorBox("Bilgisayar Kullanımı", error.message)),
                    })),
                  ]),
                ],
              },
            ]
          : []),
        helpMenu(shell),
      ]),
    );
  };
  setMenu();
  let engine,
    closing = false;
  app.on("before-quit", () => {
    closing = true;
    unbindStop();
    computer?.stop();
    engine?.stop();
  });
  win.on("closed", () => app.quit());
  const web = win.webContents;
  ipcMain.handle("gp:beta",(event,op)=>{
    if(!engine || event.sender!==web || event.senderFrame!==web.mainFrame ||
      new URL(event.senderFrame.url).origin!==engine.origin ||
      !["state","on","off","show","check"].includes(op)) throw Error("Forbidden");
    return update("beta-"+op);
  });
  win.once("closed",()=>ipcMain.removeHandler("gp:beta"));
  ipcMain.handle("gp:check-for-updates", (event) => {
    if (
      engine &&
      event.sender === web &&
      event.senderFrame === web.mainFrame &&
      new URL(event.senderFrame.url).origin === engine.origin
    )
      return update("menu");
  });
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
  ipcMain.handle(
    windows ? "gp:android-project" : "gp:apple-project",
    (event, cwd) => {
      if (
        !engine ||
        event.sender !== web ||
        event.senderFrame !== web.mainFrame ||
        new URL(event.senderFrame.url).origin !== engine.origin
      )
        return false;
      return windows
        ? require("./devices").isAndroidProject(cwd)
        : isAppleProject(cwd);
    },
  );
  win.on("page-title-updated", (ev) => {
    ev.preventDefault();
    win.setTitle("GpCode");
  });
  const { trustedFrame, openWebLink } = require("./external");
  const pusula = require("./pusula").assistant({
    base:opts.base, resources:opts.resources,
    choose:async()=>{
      const result=await dialog.showOpenDialog(win,{properties:["openDirectory"],title:"Pusula · İncelenecek klasör"});
      return result.canceled ? null : result.filePaths[0];
    }
  });
  ipcMain.handle("gp:assistant",(event,op,id,value)=>{
    if(!trustedFrame(event,web,engine?.origin))throw Error("Forbidden");
    if(["send","folder","clear","profile"].includes(op) && !win.isFocused()) throw Error("GpCode penceresini öne getir.");
    return pusula.request(op,id,value);
  });
  win.once("closed",()=>{pusula.stop();ipcMain.removeHandler("gp:assistant");});
  const {cli,pluginStore} = require("./plugins");
  const pluginRun = cli(opts);
  const managePlugins = pluginStore({
    run: pluginRun,
    chat: require("./chat-plugins").bridge(opts.base,pluginRun),
    confirm: async (provider, action, item) => {
      const t = (tr, en) => turkish ? tr : en;
      const remove = action === "remove";
      const label = remove ? t("Kaldır","Remove") : action === "connect" ? t("Kataloğu ekle","Add marketplace") : t("Kur","Install");
      const scope = provider === "codex" ? t("GpCode’un paylaşılan Codex profili","GpCode shared Codex profile") :
        t("Claude Code kullanıcı profili, GpCode dışındaki oturumlar dahil","Claude Code user profile, including sessions outside GpCode");
      const warning = remove ? "" : t("Eklentiler kod çalıştırabilir ve dosyalarına erişebilir. Yalnızca güvendiğin kaynakları kullan.",
        "Plugins can run code and access your files. Only use sources you trust.");
      const {response} = await dialog.showMessageBox(win,{
        type: "warning", message: label + " · " + item.id,
        detail: [scope,item.source,warning].filter(Boolean).join("\n\n"),
        buttons:[t("Vazgeç","Cancel"),label], defaultId:0,cancelId:0,
      });
      return response===1 && !win.isDestroyed() && win.isVisible();
    },
  });
  ipcMain.handle("gp:plugins", (event, provider, action, id) => {
    if (!trustedFrame(event, web, engine?.origin) || !win.isVisible()) return {error:"invalid"};
    return managePlugins(provider, action, id);
  });
  win.once("closed", () => ipcMain.removeHandler("gp:plugins"));
  ipcMain.on("gp:language", (event, tr) => {
    if (typeof tr !== "boolean" || tr === turkish || !trustedFrame(event, web, engine?.origin)) return;
    turkish = tr;
    setMenu();
  });
  let pickerBusy = false;
  ipcMain.handle("gp:capture-area", async (event) => {
    if (pickerBusy || !win.isFocused() || !trustedFrame(event, web, engine?.origin)) return false;
    pickerBusy = true;
    try {
      if (windows) await shell.openExternal("ms-screenclip:");
      else await require("node:util").promisify(require("node:child_process").execFile)(
        "/usr/sbin/screencapture", ["-i", "-c"]);
      return true;
    } catch {
      return false;
    } finally {
      pickerBusy = false;
    }
  });
  const external = (url) => openWebLink(shell, url);
  ipcMain.handle("gp:open-external", (event, url) =>
    trustedFrame(event, web, engine?.origin) && external(url)
  );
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
    let computerTransport;
    if (
      (windows ||
        (process.platform === "darwin" &&
          Number(require("node:os").release().split(".")[0]) >= 23)) &&
      fs.existsSync(helper)
    ) {
      const stopControl = () => {
        computer?.revoke();
        if (!closing && !win.isDestroyed()) setMenu();
      };
      const ui = windows ? {} : {
        ...require("./control-overlay").controlOverlay(stopControl),
        async request() {
          if (closing || win.isDestroyed()) return;
          if (!access.allowed()) return showPermissions();
          const {response} = await dialog.showMessageBox(win, {
            type:"question", message:"GpCode masaüstünü kullansın mı?",
            detail:"Bu oturumda GpCode ajanları ana ekranın görüntüsünü model sağlayıcısına gönderebilir, ekrandaki denetimleri kullanabilir ve açık uygulamaları listeleyebilir. Arka plandaki uygulamalar için ayrıca onay istenir. Durdur veya ⌘⇧Esc ile erişimi kesebilirsin.",
            buttons:["Vazgeç","Masaüstünü aç"],defaultId:0,cancelId:0,
          });
          if (response===1 && !closing && !computer?.sharedWindow) startDisplay();
        },
        async approve(name) {
          if (closing || win.isDestroyed() || !access.allowed()) return false;
          const {response} = await dialog.showMessageBox(win,{
            type:"question",message:"“"+name+"” uygulamasına erişilsin mi?",
            detail:"GpCode ajanları bu uygulamanın ana ekrandaki pencerelerini arka planda da görüntüleyebilir, görüntüleri modele gönderebilir ve erişilebilir denetimleri kullanabilir. Durdur ile izin sona erer.",
            buttons:["Reddet","Bu oturumda izin ver"],defaultId:0,cancelId:0,
          });
          return response===1 && !closing && access.allowed();
        },
      };
      computer = require("./computer-use").computerUse(helper,undefined,ui);
      try {
        computerTransport = await computer.start();
      } catch (error) {
        console.error("Bilgisayar kullanımı başlatılamadı:", error.message);
        computer = undefined;
      }
    }
    if (computer && !windows) {
      const {powerMonitor} = require("electron");
      const endSharing = () => {
        if (!computer?.sharedWindow || win.isDestroyed()) return;
        computer.revoke();
        setMenu();
      };
      powerMonitor.on("lock-screen",endSharing);
      powerMonitor.on("suspend",endSharing);
      const monitor = setInterval(() => {
        if (computer?.sharedWindow && !access.allowed()) endSharing();
      },1000);
      win.once("closed",()=> {
        clearInterval(monitor);
        powerMonitor.off("lock-screen",endSharing);
        powerMonitor.off("suspend",endSharing);
      });
    }
    engine = await start({ ...opts, computerTransport });
    if (closing) {
      engine.stop();
      return;
    }
    if (computer && !engine.computerUseRegistered) {
      computer.stop();
      computer = undefined;
    }
    setMenu();
    engine.child.once("exit", () => {
      computer?.stop();
      computer = undefined;
      setMenu();
      if (!closing && !win.isDestroyed()) {
        web.stop();
        win.loadURL("about:blank");
        dialog.showErrorBox(
          "GpCode",
          "Yerel sunucu kapandı. GpCode’u yeniden başlat.",
        );
      }
    });
    // Upstream asset names stay identical when we patch the locale registry.
    // Invalidate just the HTTP cache on upgrades, preserving sign-ins and settings.
    const cacheVersion = path.join(opts.base, "workbench-cache-version");
    const current = app.getVersion() + "-pusula-1";
    const previous = await fs.promises.readFile(cacheVersion, "utf8").catch(() => "");
    if (current !== previous) {
      await web.session.clearCache()
        .then(() => fs.promises.writeFile(cacheVersion, current))
        .catch(() => console.warn("Workbench cache refresh failed"));
    }
    await web.session.cookies.set(engine.cookie);
    await win.loadURL(engine.origin);
  } catch (err) {
    computer?.stop();
    computer = undefined;
    if (!closing) setMenu();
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
