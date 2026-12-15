const tasks = require("./tasks");
const History = require("./history");
const agentDevice = require("./agent-device");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
function windows(result) {
  const all = result.rateLimitsByLimitId;
  const limits =
    all && Object.keys(all).length
      ? Object.entries(all).map(
          ([id, limit]) => limit && { ...limit, limitId: limit.limitId || id },
        )
      : [result.rateLimits];
  return limits.filter(Boolean).flatMap((l) =>
    ["primary", "secondary", "individualLimit"].flatMap((k) => {
      const w = l[k];
      if (!w) return [];
      const n =
        w.remainingPercent ??
        (Number.isFinite(w.usedPercent) ? 100 - w.usedPercent : null);
      if (!Number.isFinite(n)) return [];
      return [
        {
          id: k === "individualLimit" ? "individual" : k,
          bucket: l.limitId || "codex",
          name: l.limitName || l.limitId || "Codex",
          minutes: w.windowDurationMins,
          remaining: Math.max(0, Math.min(100, n)),
          reset: w.resetsAt ? w.resetsAt * 1000 : null,
        },
      ];
    }),
  );
}
class Client {
  pending = new Map();
  seq = 0;
  thread = null;
  timer = null;
  state = {
    queue: [],
    plan: false,
    paused: false,
    jobs: [],
    steps: [],
    models: [],
    limits: [],
    messages: [],
    busy: false,
    status: "Bağlanıyor…",
  };
  chats = [];
  restore = new Set();
  persist() {
    try {
      this.history?.save(this);
    } catch {
      this.state.historyError = "Sohbet kaydedilemedi";
    }
  }
  setDevice(device) {
    this.device = device;
    this.update({ device: device?.label || null });
  }
  switchChat(index) {
    if (this.state.busy || this.state.queue.length) throw Error("busy");
    this.setDevice(null);
    const s = this.state;
    this.chats[s.index] = {
      ...this.chats[s.index],
      thread: this.thread,
      messages: s.messages,
    };
    if (index === -1)
      index = this.chats.push({ thread: null, messages: [] }) - 1;
    const chat = this.chats[index];
    if (!chat) throw Error("chat");
    this.thread = chat.thread;
    this.state.steps = [];
    this.state.historyError = null;
    this.update({
      index,
      messages: chat.messages,
      titles: this.chats.map(
        (c, i) => c.messages[0]?.text.slice(0, 35) || "Sohbet " + (i + 1),
      ),
    });
  }
  constructor(
    home,
    notify,
    launch = spawn,
    folder,
    desktop = false,
    provider = null,
  ) {
    this.home = home;
    this.desktop = desktop;
    this.folder = folder;
    this.state.index = 0;
    this.state.titles = ["Sohbet 1"];
    this.notify = notify;
    const cwd = path.join(home, "empty");
    fs.mkdirSync(cwd, { recursive: true, mode: 0o700 });
    if (provider) {
      this.provider = provider;
      this.identity = provider.name;
      this.history = new History(home, folder, this.identity);
      try {
        this.history.load(this);
      } catch {
        this.history = null;
        this.state.historyError = "Sohbet arşivi okunamadı";
      }
      this.ready = Promise.resolve().then(() => this.refresh());
      return;
    }
    const env = {
      ...process.env,
      CODEX_HOME: home,
      PATH:
        process.platform === "win32"
          ? process.env.PATH
          : process.env.PATH +
            ":/opt/homebrew/bin:/usr/local/bin:/Applications/Codex.app/Contents/Resources",
    };
    for (const k of ["OPENAI_API_KEY", "CODEX_API_KEY", "CODEX_ACCESS_TOKEN"])
      delete env[k];
    const bundled =
      process.platform === "darwin" && process.versions.electron
        ? path.join(
            process.defaultApp
              ? path.join(__dirname, "../../.native")
              : process.resourcesPath,
            "codex",
          )
        : null;
    if (bundled)
      env.PATH = [
        path.join(bundled, "bin"),
        path.join(bundled, "codex-path"),
        env.PATH,
      ].join(":");
    const child = (this.child = launch(
      bundled
        ? path.join(bundled, "bin/codex")
        : require("../../platforms/windows/platform").codexCommand(env),
      [
        "app-server",
        "-c",
        folder ? "features.shell_tool=true" : "features.shell_tool=false",
        "-c",
        'cli_auth_credentials_store="file"',
      ],
      { cwd, env, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
    ));
    child.once("error", () => this.fail("Codex CLI bulunamadı."));
    child.once("exit", () => this.fail("Codex kapandı."));
    child.stdin.on("error", () => this.fail("Codex bağlantısı kesildi."));
    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      let m;
      try {
        m = JSON.parse(line);
      } catch {
        return;
      }
      if (
        m.method === "item/tool/requestUserInput" &&
        m.params.threadId === this.thread
      ) {
        this.update({ question: { id: m.id, questions: m.params.questions } });
        return;
      }
      if (m.method === "item/tool/call" && m.id != null)
        return agentDevice.respond(this, m);
      if (m.method && m.id != null)
        return this.write({
          id: m.id,
          error: { code: -32601, message: "Unsupported" },
        });
      if (m.id != null) return this.pending.get(m.id)?.(m);
      this.event(m);
    });
    this.ready = this.start().catch(() => {
      if (!this.dead) this.fail("Codex başlatılamadı.");
    });
  }
  write(v) {
    this.child.stdin.write(JSON.stringify(v) + "\n");
  }
  rpc(method, params) {
    if (this.dead) return Promise.reject(Error("closed"));
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => finish({ error: true }), 30000);
      const finish = (m) => {
        clearTimeout(timeout);
        this.pending.delete(id);
        m.error ? reject(Error(method)) : resolve(m.result);
      };
      this.pending.set(id, finish);
      this.write({ id, method, params });
    });
  }
  fail(status) {
    if (this.dead) return;
    this.persist();
    this.dead = true;
    this.loginId = null;
    clearTimeout(this.debounce);
    clearInterval(this.timer);
    for (const finish of this.pending.values()) finish({ error: true });
    this.child?.kill();
    this.controller?.abort();
    this.update({
      status,
      busy: false,
      connected: false,
      limits: [],
      signingIn: false,
      models: [],
    });
  }
  // Send the first token immediately, then batch bursts of desktop IPC updates.
  publishText(progress) {
    if (!this.desktop || this.state.progress !== progress) {
      this.update({ progress });
      return;
    }
    if (!this.textTimer)
      this.textTimer = setTimeout(() => {
        this.textTimer = null;
        if (!this.dead && this.state.busy) this.notify(this.state);
      }, 32);
  }
  update(next) {
    if (next.busy === false) {
      clearTimeout(this.textTimer);
      this.textTimer = null;
    }
    if (next.busy !== undefined)
      this.state.progress = next.busy ? "Düşünülüyor…" : null;
    Object.assign(this.state, next);
    if (next.index !== undefined || next.busy === false || next.model)
      this.persist();
    this.notify(this.state);
  }
  async start() {
    await this.rpc("initialize", {
      capabilities: { experimentalApi: true },
      clientInfo: {
        name: "gpcode",
        title: "GpCode",
        version: require("../../package.json").version,
      },
    });
    this.write({ method: "initialized" });
    await this.refresh();
    this.timer = setInterval(() => {
      if (this.state.connected) this.quota();
    }, 300000);
  }
  async login(open) {
    if (this.startingLogin || this.state.connected) return;
    this.startingLogin = true;
    try {
      if (!this.loginId) {
        const { authUrl, loginId } = await this.rpc("account/login/start", {
          type: "chatgpt",
        });
        if (!loginId || new URL(authUrl).origin !== "https://auth.openai.com")
          throw Error("invalid login");
        this.loginId = loginId;
        this.loginUrl = authUrl;
      }
      this.update({ signingIn: true, status: "Tarayıcıda giriş bekleniyor…" });
      await open(this.loginUrl);
    } catch {
      await this.cancelLogin();
      this.update({
        status: "Giriş açılamadı. Diğer Codex girişlerini kapatıp tekrar dene.",
      });
    } finally {
      this.startingLogin = false;
    }
  }
  async cancelLogin() {
    const loginId = this.loginId;
    this.loginId = this.loginUrl = null;
    this.update({ signingIn: false, status: "ChatGPT ile giriş yap" });
    if (loginId)
      await this.rpc("account/login/cancel", { loginId }).catch(() => {});
  }
  async refresh() {
    if (this.provider) return require("./providers").refresh(this);
    const { account } = await this.rpc("account/read", { refreshToken: false });
    const identity = account?.email || account?.type;
    if (this.desktop && identity !== this.identity) {
      this.persist();
      this.history = null;
      this.identity = identity;
      this.chats = [];
      this.thread = null;
      this.restore.clear();
      Object.assign(this.state, {
        jobs: [],
        queue: [],
        steps: [],
        paused: false,
        plan: false,
      });
      this.device = null;
      Object.assign(this.state, {
        messages: [],
        index: 0,
        titles: ["Sohbet 1"],
        model: null,
        device: null,
        writable: false,
      });
      if (identity) {
        const history = new History(this.home, this.folder, identity);
        try {
          history.load(this);
          this.history = history;
        } catch {
          this.state.historyError = "Sohbet arşivi okunamadı";
        }
      }
    }
    if (!account)
      return this.update({
        status: "ChatGPT ile giriş yap",
        connected: false,
        limits: [],
        models: [],
      });
    this.loginId = this.loginUrl = null;
    this.update({
      connected: true,
      signingIn: false,
      status: account.email || account.type,
      quotaEmail: account.email,
      checked: null,
      loadingModels: true,
    });
    await Promise.all([
      this.quota(),
      this.catalog()
        .catch(() => {
          this.update({ models: [], model: null });
        })
        .finally(() => this.update({ loadingModels: false })),
    ]);
  }
  async catalog() {
    let cursor = null,
      models = [];
    do {
      const page = await this.rpc("model/list", { cursor, limit: 100 });
      models.push(
        ...page.data
          .filter((m) => !m.hidden)
          .map((m) => ({
            id: m.model || m.id,
            label: m.displayName || m.model || m.id,
            default: m.isDefault,
            efforts: (m.supportedReasoningEfforts || [])
              .map((x) => x.reasoningEffort)
              .filter(Boolean),
            defaultEffort: m.defaultReasoningEffort,
          })),
      );
      cursor = page.nextCursor;
    } while (cursor);
    const model =
      models.find((x) => x.id === this.state.model) ||
      models.find((x) => x.default) ||
      models[0];
    this.update({ models, model: model?.id });
  }
  async quota() {
    const seq = (this.quotaSeq = (this.quotaSeq || 0) + 1);
    try {
      const limits = windows(await this.rpc("account/rateLimits/read", null));
      if (seq === this.quotaSeq) this.update({ limits, checked: Date.now() });
    } catch {
      if (seq === this.quotaSeq) this.update({ limits: [], checked: null });
    }
  }
  event({ method, params: p }) {
    if (method === "account/login/completed") {
      if (p.loginId && p.loginId !== this.loginId) return;
      this.loginId = this.loginUrl = null;
      this.update({ signingIn: false, status: "Hesap doğrulanıyor…" });
      if (p.success)
        this.refresh().catch(() => this.update({ status: "Hesap okunamadı" }));
      else this.update({ status: "Giriş başarısız" });
      return;
    }
    if (method === "account/rateLimits/updated" && this.state.connected) {
      clearTimeout(this.debounce);
      this.debounce = setTimeout(() => this.quota(), 1000);
    }
    if (this.summaryEvent?.(method, p)) return;
    if (tasks.handleWorker(this, method, p)) return;
    if (!this.thread || p?.threadId !== this.thread) return;
    if (method === "turn/plan/updated") this.update({ steps: p.plan || [] });
    const messages = this.state.messages;
    if (method === "item/started") {
      const item = p.item;
      const labels = {
        commandExecution: "Komut çalıştırılıyor…",
        fileChange: "Dosyalar düzenleniyor…",
        mcpToolCall: "Araç kullanılıyor…",
        dynamicToolCall: "Araç kullanılıyor…",
        webSearch: "Web’de aranıyor…",
        imageView: "Görsel inceleniyor…",
        plan: "Plan hazırlanıyor…",
        contextCompaction: "Sohbet sıkıştırılıyor…",
        reasoning: "Düşünülüyor…",
        collabAgentToolCall: "Alt görev yürütülüyor…",
      };
      const label = labels[item.type];
      if (label) {
        const detail = (
          item.command ||
          item.changes?.[0]?.path ||
          item.tool ||
          ""
        )
          .replace(/\s+/g, " ")
          .slice(0, 100);
        this.update({ progress: detail ? label + " " + detail : label });
      }
    }
    if (method === "item/agentMessage/delta" || method === "item/plan/delta") {
      let msg = messages.findLast((m) => m.item === p.itemId);
      if (!msg) {
        msg = { item: p.itemId, text: "" };
        messages.push(msg);
      }
      msg.text += p.delta;
      this.publishText(
        method === "item/plan/delta" ? "Plan hazırlanıyor…" : "Yazılıyor…",
      );
    }
    if (method === "item/completed") {
      this.state.progress = this.state.busy ? "Düşünülüyor…" : null;
      if (["plan", "agentMessage"].includes(p.item.type)) {
        const old = messages.findLast((m) => m.item === p.item.id);
        if (old) old.text = p.item.text ?? old.text;
        else if (p.item.text)
          messages.push({ item: p.item.id, text: p.item.text });
      }
      this.notify(this.state);
    }
    if (method === "turn/started") this.turn = p.turn.id;
    if (
      method === "item/completed" &&
      ["commandExecution", "fileChange"].includes(p.item.type)
    ) {
      messages.push({
        activity: true,
        text:
          p.item.command ||
          p.item.changes?.map((x) => x.path).join("\n") ||
          p.item.type,
      });
      this.notify(this.state);
    }
    if (method === "turn/completed") {
      if (this.device?.kind !== "ios") {
        this.device = null;
        this.state.device = null;
      }
      this.state.question = null;
      this.turn = null;
      if (p.turn.status === "failed")
        messages.push({
          error: true,
          text: "İstek başarısız. Modeli ve kotayı kontrol et.",
        });
      if (p.turn.status !== "completed" && this.state.queue.length)
        this.state.paused = true;
      this.update({ busy: false });
      this.quota();
      tasks.drain(this);
    }
  }
  choose(id) {
    if (!this.state.models.some((m) => m.id === id)) throw Error("model");
    this.update({ model: id });
  }
  async send(text, image) {
    if (
      image &&
      (!/^data:image\/(png|jpeg|webp);base64,/.test(image) ||
        image.length > 12000000)
    )
      throw Error("image");
    if (this.state.busy || !text.trim() || !this.state.connected)
      throw Error("unavailable");
    const model = this.state.model;
    const effort = require("./reasoning").current(this.state);
    this.choose(model);
    this.history?.authorize?.(this);
    if (this.provider) return require("./providers").send(this, text, image);
    this.update({ busy: true, steps: [] });
    try {
      if (this.restore.has(this.thread)) {
        try {
          await this.rpc("thread/resume", {
            threadId: this.thread,
            cwd: this.folder,
            model,
            approvalPolicy: "never",
            sandbox: "read-only",
          });
        } catch (err) {
          this.update({
            historyError:
              "Codex bu sohbeti sürdüremedi. Önceki mesajları okuyabilir veya yeni bir sohbet açabilirsin.",
          });
          throw err;
        }
        this.state.historyError = null;
        this.restore.delete(this.thread);
      }
      if (!this.thread) {
        const thread = (
          await this.rpc("thread/start", {
            model,
            approvalPolicy: "never",
            cwd: this.folder,
            sandbox:
              !this.state.plan && this.state.writable
                ? "workspace-write"
                : "read-only",
            modelProvider: "openai",
            ephemeral: !this.desktop,
            dynamicTools: this.desktop ? [agentDevice.spec] : undefined,
          })
        ).thread.id;
        const items = require("./project")
          .context(this.state.messages)
          .map(({ role, text }) => ({
            type: "message",
            role,
            content: [
              { type: role === "user" ? "input_text" : "output_text", text },
            ],
          }));
        if (items.length)
          await this.rpc("thread/inject_items", { threadId: thread, items });
        this.thread = thread;
      }
      this.history?.claim?.(this);
      if (!this.state.messages.length)
        this.state.titles[this.state.index] = text.slice(0, 35);
      this.state.messages.push({ user: true, text, model });
      this.persist();
      this.notify(this.state);
      await this.rpc("turn/start", {
        threadId: this.thread,
        model,
        effort,
        input: [
          { type: "text", text, text_elements: [] },
          ...(image ? [{ type: "image", url: image }] : []),
        ],
        approvalPolicy: "never",
        cwd: this.folder,
        collaborationMode: {
          mode: this.state.plan ? "plan" : "default",
          settings: {
            model,
            reasoning_effort: effort,
            developer_instructions: null,
          },
        },
        sandboxPolicy:
          this.folder && !this.state.plan && this.state.writable
            ? {
                type: "workspaceWrite",
                writableRoots: [this.folder],
                networkAccess: false,
              }
            : { type: "readOnly", networkAccess: false },
      });
    } catch (e) {
      this.device = null;
      this.update({ busy: false, device: null });
      throw e;
    }
  }
}
module.exports = { Client, windows };
