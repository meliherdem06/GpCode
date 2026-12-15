const {
  app,
  BrowserWindow,
  WebContentsView,
  ipcMain,
  dialog,
  Menu,
  session,
  shell,
} = require("electron");
const fs = require("node:fs"),
  path = require("node:path");
const { profile, partition } = require("../../packages/core/profiles");
const { configureAbout, helpMenu } = require("./about");
let win,
  file,
  profiles = [],
  active;
const { Client } = require("../../packages/core/codex");
const workspace = require("../../packages/core/workspace");
let browser, upgrade, voice;
const tasks = require("../../packages/core/tasks"),
  review = require("../../packages/core/review");
const clients = new Map();
const { Project } = require("../../packages/core/project");
const providers = require("../../packages/core/providers");
let project;
function blocked() {
  const s = clients.get(active)?.state;
  return (
    s &&
    (s.busy || s.queue.length || s.jobs.some((j) => j.status === "running"))
  );
}
function attach(id, c) {
  if (
    !project ||
    active !== id ||
    c.dead ||
    !c.state.connected ||
    c.folder !== project.folder
  )
    return;
  try {
    project.attach(c);
  } catch {
    c.state.historyError =
      "Proje geçmişi açılamadı. Klasörü ve disk erişimini kontrol et.";
    c.state.connected = false;
  }
}
function keyFile(id) {
  return home(id) + ".secret";
}
function apiClient(p) {
  if (!p.provider) return null;
  const { safeStorage } = require("electron");
  return providers.adapter(
    p.provider,
    safeStorage.decryptString(fs.readFileSync(keyFile(p.id))),
  );
}
let mode = true;
let signingIn;
async function signIn(id) {
  const c = connect(id);
  if (
    signingIn &&
    signingIn !== c &&
    (signingIn.loginId || signingIn.startingLogin)
  )
    throw Error("Önce diğer hesaptaki girişi tamamla veya iptal et.");
  signingIn = c;
  await c.ready;
  if (c.dead) throw Error(c.state.status);
  if (active !== id || !mode || c.state.connected) return;
  await c.login((url) => require("electron").shell.openExternal(url));
}
if (process.platform === "win32") {
  const root = require("../../platforms/windows/platform").dataRoot();
  fs.mkdirSync(root, { recursive: true });
  app.setPath("userData", root);
}
if (process.platform === "win32" && app.isPackaged)
  require("../../platforms/windows/platform").useBundledTools(
    process.resourcesPath,
    process.env,
  );
if (process.platform === "darwin")
  process.env.PATH += ":/opt/homebrew/bin:/usr/local/bin";
const remote = require("../../packages/core/remote");
let link,
  starting = false;
function disconnect() {
  link?.close();
}
async function pair(p, host) {
  if (starting || !remote.addresses().includes(host))
    throw Error("Ağ adresi geçersiz");
  const c = clients.get(p.id);
  if (!c?.state.connected || c.state.device || c.state.writable)
    throw Error("Önce giriş yap ve yazma ve cihaz izinlerini kapat");
  starting = true;
  try {
    disconnect();
    const server = await remote.serve(
      host,
      c,
      async (ip) => {
        const answer = await dialog.showMessageBox(win, {
          message: "Telefon bağlansın mı?",
          detail:
            ip +
            " • " +
            p.label +
            "\nBu cihaz bir saat boyunca seçili projenin tüm sohbetlerini okuyabilir, modeli değiştirebilir ve Codex’e komut gönderebilir. Yalnızca kendi cihazını onayla.",
          buttons: ["Reddet", "Bağlan"],
          cancelId: 0,
        });
        if (answer.response !== 1 || link !== server) return false;
        win.webContents.send("phone", "connected");
        return true;
      },
      () => {
        if (link === server) {
          link = null;
          if (!win.isDestroyed()) win.webContents.send("phone", "closed");
        }
      },
    );
    if (active !== p.id || !mode || c.dead || clients.get(p.id) !== c) {
      server.close();
      throw Error("Profil değişti");
    }
    link = server;
    const qr = await require("qrcode").toDataURL(link.url, {
      width: 280,
      margin: 2,
    });
    return { qr, fingerprint: server.fingerprint };
  } finally {
    starting = false;
  }
}
function home(id) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw Error("id");
  return path.join(app.getPath("userData"), "codex", id);
}
const { quotaAction } = require("../../packages/core/quota");
const quotaMemory = new Map();
let quotaScheduled = false;
function scheduleQuota() {
  if (quotaScheduled) return;
  quotaScheduled = true;
  queueMicrotask(() => {
    quotaScheduled = false;
    if (!mode || !project || !win || win.isDestroyed() || link || starting)
      return;
    const current = clients.get(active);
    if (!current || current !== project.active || current.device) return;
    const model = current.state.model;
    const accounts = profiles.flatMap((p) => {
      const c = clients.get(p.id);
      if (
        !p.enabled ||
        p.provider ||
        !c ||
        c.dead ||
        c.folder !== project.folder
      )
        return [];
      const s = c.state;
      if (!s.connected || !s.quotaEmail || s.loadingModels) return [];
      return [
        {
          id: p.id,
          label: p.label,
          email: s.quotaEmail,
          checked: s.checked,
          windows: s.limits.filter((w) => w.bucket === "codex"),
          ready:
            !s.busy &&
            !s.plan &&
            !c.device &&
            !s.queue.length &&
            !s.jobs.some((job) => job.status === "running") &&
            s.models.some((m) => m.id === model),
        },
      ];
    });
    const action = quotaAction(
      accounts,
      active,
      model,
      blocked() || current.state.plan,
      quotaMemory,
    );
    if (!action) return;
    if (action.target) {
      try {
        select(action.target);
        if (active !== action.target || project.active !== clients.get(active))
          throw Error("Account unavailable");
        clients.get(active).choose(model);
      } catch {
        win.webContents.send(
          "quota",
          "Kota bitti. Hesap değiştirilemedi. Hesapları kontrol et.",
        );
        return;
      }
    }
    win.webContents.send("quota", action.message);
  });
}
function connect(id) {
  let c = clients.get(id);
  if (!c || c.dead) {
    const profile = profiles.find((x) => x.id === id);
    let api;
    try {
      api = apiClient(profile);
    } catch {
      api = {
        name: providers.providers[profile.provider].name,
        async models() {
          throw Error("Anahtar açılamadı. Hesabı kaldırıp tekrar ekle.");
        },
      };
    }
    c = new Client(
      home(id),
      (state) => {
        if (clients.get(id) === c) {
          attach(id, c);
          scheduleQuota();
        }
        if (clients.get(id) === c && !win.isDestroyed())
          win.webContents.send("codex", id, state);
      },
      undefined,
      profile.folder,
      true,
      api,
    );
    c.confirmContext = () =>
      dialog.showMessageBoxSync(win, {
        message:
          "Bu sohbeti " + profile.label + " ile sürdürmek istiyor musun?",
        detail:
          "Önceki sohbet metni " +
          (api?.name || "ChatGPT") +
          " (" +
          c.state.status +
          ") hesabına gönderilecek. Görseller, araç kayıtları ve oturum bilgileri aktarılmaz.",
        buttons: ["Vazgeç", "Sohbeti sürdür"],
        cancelId: 0,
        defaultId: 0,
      }) === 1;
    clients.set(id, c);
  }
  return c;
}
app.on("before-quit", () => {
  require("../../packages/core/ios-hub").close();
  disconnect();
  workspace.close();
  for (const c of clients.values()) c.fail("Kapatılıyor");
});
const views = new Map();
function save(next) {
  fs.writeFileSync(file + ".tmp", JSON.stringify(next), { mode: 0o600 });
  fs.renameSync(file + ".tmp", file);
  profiles = next;
}
function render() {
  win.webContents.send("state", {
    profiles,
    active,
    mode,
    sessions: Object.fromEntries([...clients].map(([id, c]) => [id, c.state])),
  });
}
function layout() {
  const [width, height] = win.getContentSize();
  for (const view of views.values())
    view.setBounds({ x: 290, y: 0, width: width - 290, height });
}
function warm(p) {
  const view = new WebContentsView({
    webPreferences: {
      partition: partition(p),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  views.set(p.id, view);
  win.contentView.addChildView(view);
  view.setVisible(false);
  const web = view.webContents;
  web.session.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  web.setWindowOpenHandler(() => ({ action: "deny" }));
  web.on("will-navigate", (e, url) => {
    const u = new URL(url);
    if (
      u.protocol !== "https:" ||
      !/(^|\.)(chatgpt\.com|openai\.com|auth0\.com|accounts\.google\.com|appleid\.apple\.com|account\.apple\.com|login\.live\.com|login\.microsoftonline\.com)$/.test(
        u.hostname,
      )
    )
      e.preventDefault();
  });

  layout();
}
function select(id) {
  if (!views.has(id)) return;
  if (profiles.find((p) => p.id === id)?.provider) mode = true;
  if (active !== id && project && blocked()) {
    dialog.showMessageBoxSync(win, {
      message: "Hesap değiştirmeden önce çalışan görevi bitir veya durdur.",
    });
    return;
  }
  if (active !== id || !mode) {
    voice?.({ op: "cancel" });
    disconnect();
    clients.get(active)?.setDevice(null);
  }
  if (active !== id || !mode) browser?.("close");
  if (active !== id) project?.detach();
  if (active !== id)
    fs.writeFileSync(
      path.join(app.getPath("userData"), "selected-profile"),
      id,
      { mode: 0o600 },
    );
  active = id;
  for (const [key, v] of views) v.setVisible(!mode && key === id);
  if (mode) {
    if (!profiles.find((p) => p.id === id).enabled)
      save(profiles.map((x) => (x.id === id ? { ...x, enabled: true } : x)));
    const client = connect(id);
    attach(id, client);
    scheduleQuota();
    win.webContents.focus();
  } else {
    const web = views.get(id).webContents;
    if (!web.getURL() || web.getURL() === "about:blank")
      web.loadURL("https://chatgpt.com/").catch(() => {});
    web.focus();
  }
  render();
}
async function command(event, op, data) {
  if (
    event.sender !== win.webContents ||
    event.senderFrame !== win.webContents.mainFrame
  )
    return;
  if (op === "dictate" && data.op === "cancel") return voice(data);
  if (op === "updates") return upgrade(data.op);
  if (op === "about") return app.showAboutPanel();
  const p = profiles.find((x) => x.id === data?.id);
  if (op === "add-api") {
    if (blocked()) throw Error("Önce çalışan yanıtı durdur.");
    const { safeStorage } = require("electron");
    if (!safeStorage.isEncryptionAvailable())
      throw Error("Anahtar zinciri kullanılamıyor.");
    const key = data.key.trim();
    if (!key) throw Error("API anahtarı gerekli.");
    const api = providers.adapter(data.provider, key);
    await api.models();
    if (blocked()) throw Error("Önce çalışan yanıtı durdur.");
    const next = {
      ...profile({ label: data.label.trim() || api.name, model: "", left: "" }),
      enabled: true,
      provider: data.provider,
      folder: project?.folder,
    };
    fs.mkdirSync(path.dirname(keyFile(next.id)), {
      recursive: true,
      mode: 0o700,
    });
    fs.writeFileSync(keyFile(next.id), safeStorage.encryptString(key), {
      mode: 0o600,
    });
    save([...profiles, next]);
    warm(next);
    mode = true;
    select(next.id);
    return;
  }
  if (op === "add-account") {
    if (project && blocked()) throw Error("Önce çalışan yanıtı durdur.");
    if ((signingIn?.loginId || signingIn?.startingLogin) && !signingIn.dead) {
      mode = true;
      select([...clients].find(([, c]) => c === signingIn)?.[0]);
      return;
    }
    const next = {
      ...profile({
        label: "Hesap " + (profiles.length + 1),
        model: "",
        left: "",
      }),
      enabled: true,
      autoLabel: true,
      folder: project?.folder,
    };
    save([...profiles, next]);
    warm(next);
    mode = true;
    select(next.id);
    return signIn(next.id);
  }
  if (op === "mode" && p && !p.provider) {
    mode = !mode;
    select(p.id);
  }
  if (p && mode && active === p.id) {
    if (op === "browser") return browser(data.op, data);
    if (op === "dictate") return voice(data);
    if (op === "loadAccounts") {
      for (const profile of profiles) connect(profile.id);
      render();
      return;
    }
    if (op === "move") {
      const target = profiles.find((x) => x.id === data.target);
      if (!target) throw Error("Hesap seç");
      const c = connect(target.id);
      await c.ready;
      if (
        !c.state.connected ||
        c.state.busy ||
        !c.state.models.some((m) => m.id === data.model)
      )
        throw Error("Hesap veya model kullanılamıyor");
      if (active !== p.id || clients.get(target.id) !== c)
        throw Error("Hesap değişti.");
      if (project && blocked()) throw Error("Önce çalışan görevi durdur.");
      if (project && c.state.connected) {
        select(target.id);
        c.choose(data.model);
        return;
      }
      if (data.copy && !project && !target.provider) {
        const from = clients.get(p.id);
        if (!from || from.state.busy || link || starting)
          throw Error("Uzak bağlantıyı kapat ve yanıtı bekle");
        if (
          dialog.showMessageBoxSync(win, {
            message: "Sohbet metni diğer hesaba kopyalansın mı?",
            detail:
              p.label +
              " → " +
              target.label +
              " (" +
              c.state.status +
              ")\n" +
              from.state.messages.length +
              " kayıt. Metinler hedef hesabın yeni sohbetinde saklanır. Görseller ve araç kayıtları taşınmaz. Hedef proje: " +
              (target.folder || "Seçilmedi"),
            buttons: ["Vazgeç", "Kopyala"],
            cancelId: 0,
          }) !== 1
        )
          return;
        await tasks.transfer(from, c, data.model);
      } else c.choose(data.model);
      select(target.id);
      return;
    }
    if (op === "editor" && p.folder) {
      if (data.op === "save")
        return review.save(p.folder, data.file, data.base, data.text);
      if (
        data.op === "undo" &&
        dialog.showMessageBoxSync(win, {
          message: "Seçilen satırlar Git dizinindeki hâline döndürülsün mü?",
          detail: data.file,
          buttons: ["Vazgeç", "Geri al"],
          cancelId: 0,
        }) !== 1
      )
        return null;
      return review.review(
        p.folder,
        data.file,
        data.op,
        data.selected,
        data.version,
      );
    }
    if (op === "networks") return remote.addresses();
    if (op === "pair" && !p.provider) return pair(p, data.host);
    if (op === "disconnect") return disconnect();
    if (op === "arm" && !p.provider) {
      const c = clients.get(p.id);
      if (!c) return;
      if (c.device) {
        c.setDevice(null);
        return;
      }
      if (c.state.busy || c.state.plan || link || starting)
        throw Error("Önce uzak bağlantıyı kapat ve yanıtın bitmesini bekle");
      const d = workspace.selected(p.id, data.index);
      if (!d?.on) throw Error("Açık bir cihaz seç");
      if (d.kind === "ios") return c.setDevice(d);
      if (
        dialog.showMessageBoxSync(win, {
          message: d.label + " için bir yanıtlık cihaz erişimi verilsin mi?",
          detail:
            "Codex ekranı OpenAI’a gönderebilir, uygulamalara dokunabilir ve ayarları değiştirebilir. Yalnızca test cihazı kullan.",
          buttons: ["Vazgeç", "İzin ver"],
          cancelId: 0,
        }) === 1
      )
        c.setDevice(d);
      return;
    }
    if (op === "work") {
      if (data.kind === "term" && project?.folder) {
        const dir = path.join(project.dir, "shell");
        fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
        return workspace.work(win, { ...p, id: p.folder }, dir, data);
      }
      const result = await workspace.work(win, p, home(p.id), data);
      if (
        data.kind === "device" &&
        p.id === active &&
        !p.provider &&
        !link &&
        !starting
      ) {
        const d = workspace.selected(p.id, data.index),
          c = clients.get(p.id);
        if (d?.kind === "ios" && c && !c.state.plan && !c.state.busy) {
          if (data.op === "boot" && d.on) c.setDevice(d);
          if (data.op === "shutdown" && !d.on && c.device?.id === d.id)
            c.setDevice(null);
        }
      }
      return result;
    }
    if (op === "folder") {
      if (
        clients.get(p.id)?.state.jobs.some((j) => j.status === "running") ||
        clients.get(p.id)?.state.queue.length ||
        clients.get(p.id)?.state.busy
      )
        throw Error("Önce yanıtı durdur");
      const result = await dialog.showOpenDialog(win, {
        properties: ["openDirectory"],
        message: "Güvendiğin projeyi seç. Klasör tüm hesaplar için değişir.",
      });
      if (
        result.canceled ||
        active !== p.id ||
        !profiles.includes(p) ||
        clients.get(p.id)?.state.busy
      )
        return;
      const folder = result.filePaths[0];
      if (folder === p.folder) return;
      if (
        dialog.showMessageBoxSync(win, {
          message: "Bu proje için yeni oturum açılsın mı?",
          detail:
            folder +
            "\nAçık terminaller kapanır. Sohbet geçmişi her proje için ayrı saklanır.",
          buttons: ["Vazgeç", "Aç"],
          cancelId: 0,
        }) !== 1
      )
        return;
      browser("close");
      disconnect();
      if (
        [...clients.values()].some(
          (c) =>
            c.state.busy ||
            c.state.queue.length ||
            c.state.jobs.some((j) => j.status === "running"),
        )
      )
        throw Error("Önce çalışan yanıtları durdur.");
      workspace.close();
      project?.detach();
      project = null;
      for (const c of clients.values()) c.fail("Proje değişti");
      clients.clear();
      project = new Project(app.getPath("userData"), folder);
      save(profiles.map((x) => ({ ...x, folder })));
      for (const x of profiles) if (x.enabled || x.id === active) connect(x.id);
      render();
    }
  }
  if (op.startsWith("cx-") && p && mode && active === p.id) {
    const c = connect(p.id);
    await c.ready;
    if (active !== p.id || clients.get(active) !== c)
      throw Error("Hesap değişti");
    if (project && c.state.connected && c.history !== project)
      throw Error("Proje geçmişi hazır değil.");
    if (
      c.provider &&
      ![
        "cx-refresh",
        "cx-thread",
        "cx-model",
        "cx-compact",
        "cx-effort",
        "cx-send",
        "cx-stop",
      ].includes(op)
    )
      throw Error("Bu işlem Codex gerektiriyor.");
    if (op === "cx-effort")
      return require("../../packages/core/reasoning").select(c, data.effort);
    if (op === "cx-compact")
      return require("../../packages/core/compact").compact(c);
    if ((c.provider || c.state.compacting) && op === "cx-stop") {
      c.controller?.abort();
      return;
    }
    if (op === "cx-plan" && !c.state.busy && !c.state.queue.length) {
      c.setDevice(null);
      c.update({ plan: !c.state.plan, writable: false, steps: [] });
    }
    if (op === "cx-queue") tasks.enqueue(c, data.text);
    if (op === "cx-remove") {
      c.state.queue.splice(data.index, 1);
      c.update({ paused: !!c.state.queue.length && c.state.paused });
    }
    if (op === "cx-pause") {
      c.update({ paused: !c.state.paused });
      tasks.drain(c);
    }
    if (op === "cx-parallel") await tasks.parallel(c, data.prompts);
    if (op === "cx-cancel") await tasks.cancel(c, data.index);
    if (op === "cx-reply" && c.state.question) {
      const answers = Object.fromEntries(
        c.state.question.questions.map((q, i) => [
          q.id,
          { answers: [data.answers[i] || ""] },
        ]),
      );
      c.write({ id: c.state.question.id, result: { answers } });
      c.update({ question: null });
    }
    if (op === "cx-login") return signIn(p.id);
    if (op === "cx-cancel-login") return c.cancelLogin();
    if (op === "cx-refresh" && link) disconnect();
    if (op === "cx-refresh") await c.refresh();
    if (op === "cx-model") c.choose(data.model);
    if (op === "cx-thread") c.switchChat(data.index);
    if (op === "cx-stop" && c.turn)
      await c.rpc("turn/interrupt", { threadId: c.thread, turnId: c.turn });
    if (
      op === "cx-write" &&
      p.folder &&
      !c.state.plan &&
      !c.state.queue.length &&
      !c.state.busy
    ) {
      if (link || starting) throw Error("Uzak bağlantıyı kapat");
      const writable = !c.state.writable;
      if (
        writable &&
        dialog.showMessageBoxSync(win, {
          message: "Codex proje dosyalarını değiştirebilsin mi?",
          detail:
            p.folder +
            "\nBu oturumda dosya yazabilir ve çalışma alanında komut çalıştırabilir.",
          buttons: ["Vazgeç", "İzin ver"],
          cancelId: 0,
        }) !== 1
      )
        return;
      c.update({ writable });
    }
    if (op === "cx-send") await c.send(data.text, data.image);
  }
  if (op === "ready") render();
  if (op === "select" && p) select(p.id);
  if (op === "reload" && p)
    views
      .get(p.id)
      .webContents.loadURL("https://chatgpt.com/")
      .catch(() => {});
  if (op === "save") {
    const next = {
      folder: p?.folder,
      provider: p?.provider,
      ...profile(data, p?.id),
      enabled: p?.enabled || mode,
    };
    save(p ? profiles.map((x) => (x === p ? next : x)) : [...profiles, next]);
    if (!p) warm(next);
    select(next.id);
  }
  if (op === "remove" && p) {
    if (blocked()) throw Error("Önce görevi durdur.");
    if (
      dialog.showMessageBoxSync(win, {
        message: p.label + " oturumu bu cihazdan silinsin mi?",
        detail:
          "Hesap anahtarı ve kişisel oturum silinir. Ortak proje sohbetleri bilgisayarda kalır.",
        buttons: ["Vazgeç", "Sil"],
        cancelId: 0,
      }) !== 1
    )
      return;
    browser("close");
    disconnect();
    workspace.close(p.id);
    if (active === p.id) project?.detach();
    const client = clients.get(p.id);
    clients.delete(p.id);
    client?.fail("Silindi");
    if (
      client?.child &&
      !client.child.exitCode &&
      client.child.signalCode === null &&
      client.child.pid
    )
      await Promise.race([
        require("node:events").once(client.child, "exit"),
        require("node:timers/promises").setTimeout(1500),
      ]);
    fs.rmSync(keyFile(p.id), { force: true });
    fs.rmSync(home(p.id), { recursive: true, force: true });
    const v = views.get(p.id);
    win.contentView.removeChildView(v);
    v.webContents.close({ waitForBeforeUnload: false });
    views.delete(p.id);
    save(profiles.filter((x) => x !== p));
    active = profiles[0]?.id;
    if (!active) {
      workspace.close();
      project = new Project(app.getPath("userData"), undefined);
    }
    if (active) select(active);
    else render();
    await session.fromPartition(partition(p)).clearData();
  }
}
app.whenReady().then(() => {
  file = path.join(app.getPath("userData"), "profiles.json");
  if (fs.existsSync(file)) profiles = JSON.parse(fs.readFileSync(file, "utf8"));
  const selectedFile = path.join(app.getPath("userData"), "selected-profile");
  const last = fs.existsSync(selectedFile)
    ? fs.readFileSync(selectedFile, "utf8")
    : "";
  const initial = profiles.find((p) => p.id === last) || profiles[0];
  active = initial?.id;
  const folder = initial?.folder;
  if (
    require("../../packages/workbench/runtime").supported(
      process.platform,
      process.arch,
    ) &&
    app.isPackaged &&
    !process.argv.includes("--gp-archive")
  ) {
    return require("../../packages/workbench/workbench").launch({
      base: path.join(app.getPath("userData"), "workbench"),
      resources: process.resourcesPath,
      folder,
      profiles: [...profiles].sort(
        (a, b) => Number(b.id === active) - Number(a.id === active),
      ),
    });
  }
  project = new Project(app.getPath("userData"), folder);
  profiles = profiles.map((x) => ({ ...x, folder }));
  app.setName?.("GpCode");
  configureAbout(app);
  if (process.platform === "darwin")
    app.dock?.setIcon(path.join(__dirname, "mobile/gpcode.png"));
  win = new BrowserWindow({
    title: "GpCode",
    icon: path.join(__dirname, "mobile/gpcode.png"),
    width: 1380,
    height: 850,
    minWidth: 1000,
    minHeight: 640,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      sandbox: true,
      contextIsolation: true,
    },
  });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  browser = require("./desktop").preview(win);
  upgrade = require("./updates").updates(win);
  voice = (
    process.platform === "win32"
      ? require("../../platforms/windows/voice")
      : require("./voice")
  ).setup(win);
  ipcMain.handle("command", command);
  win.on("resize", layout);
  win.on("closed", () => app.quit());
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: "appMenu" },
      { role: "editMenu" },
      ...(process.argv.includes("--gp-archive")
        ? [
            {
              label: "GpCode",
              submenu: [
                {
                  label: "Çalışma alanına dön",
                  click: () => {
                    app.relaunch({ args: [] });
                    app.quit();
                  },
                },
              ],
            },
          ]
        : []),
      {
        label: "Hesaplar",
        submenu: Array.from({ length: 9 }, (_, i) => ({
          label: "Hesap " + (i + 1),
          accelerator: "CmdOrCtrl+" + (i + 1),
          click: () => select(profiles[i]?.id),
        })),
      },
      helpMenu(shell),
    ]),
  );
  for (const p of profiles) {
    warm(p);
    if (p.enabled || p.id === active) connect(p.id);
  }
  win.loadFile(path.join(__dirname, "index.html"));
});
