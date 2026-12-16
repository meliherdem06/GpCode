// Keep installation, policy checks and plugin storage in the provider's own CLI.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const exec = promisify(execFile);
const official = "claude-plugins-official";
const repo = "anthropics/" + official;
const directory = "anthropic-plugin-directory";
const clean = (value) =>
  typeof value === "string"
    ? value.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, " ").slice(0, 400)
    : "";

function cli({ resources, base }) {
  const env = { ...process.env };
  require("./runtime").launchOptions(resources, env);
  for (const key of [
    "ELECTRON_RUN_AS_NODE",
    "GPCODE_COMPUTER_AUTHORIZATION",
    "GPCODE_COMPUTER_URL",
    "CODEX_HOME",
  ])
    delete env[key];
  env.GIT_TERMINAL_PROMPT = "0";
  const home = os.homedir();
  const win = process.platform === "win32";
  const codex = path.join(
    resources,
    win ? "tools/codex/bin/codex.exe" : "codex/bin/codex",
  );
  const local = path.join(home, ".local", "bin", win ? "claude.exe" : "claude");
  return async (provider, args, group = "plugin", profile) => {
    const cx = provider === "codex";
    const exe = cx
      ? codex
      : fs.existsSync(local)
        ? local
        : win
          ? "claude.exe"
          : "claude";
    const options = {
      cwd: home,
      windowsHide: true,
      timeout: group === "mcp" && args[0] === "login" ? 180000 : 90000,
      maxBuffer: 24 * 1024 * 1024,
      env: cx ? { ...env, CODEX_HOME: path.join(base, "shared-codex") } : env,
    };
    if (cx && group === "probe") {
      options.env.CODEX_HOME=profile;
      return require("./chat-plugins").toolCount(exe,options);
    }
    if (cx && group === "plugin" && args[0] === "list") {
      try { await require("./curated").bootstrap(options.env.CODEX_HOME, options.env.PATH); }
      catch { /* Offline users can still manage installed plugins. */ }
    }
    const task = exec(exe, [group, ...args], options);
    task.child.stdin?.end();
    const { stdout } = await task;
    return args.includes("--json") ? JSON.parse(stdout) : null;
  };
}

function normalize(provider, data, registered) {
  const cx = provider === "codex";
  const items = new Map();
  for (const [installed, entries] of [
    [false, data.available],
    [true, data.installed],
  ]) {
    if (!Array.isArray(entries)) throw Error("invalid plugin catalog");
    for (const entry of entries) {
      const id = entry.pluginId || entry.id;
      if (
        typeof id !== "string" ||
        !/^[A-Za-z0-9][A-Za-z0-9._-]{0,149}@[a-z0-9-]+$/.test(id)
      )
        continue;
      const [name, market] = id.split("@");
      if (
        cx
          ? !["openai-curated", "openai-api-curated"].includes(market)
          : !(market === directory || (registered && market === official))
      )
        continue;
      if (!cx && installed && entry.scope !== "user") continue;
      if (!installed && cx && entry.installPolicy !== "AVAILABLE") continue;
      if (cx && !installed && entry.source && entry.source.source !== "local") continue;
      let description =
        clean(entry.description) || items.get(id)?.description || "";
      if (cx && entry.source?.source === "local" && entry.source.path) {
        try {
          const manifest = path.join(
            entry.source.path,
            ".codex-plugin/plugin.json",
          );
          if (!fs.lstatSync(manifest).isFile() || fs.statSync(manifest).size >= 131072)
            throw Error("invalid manifest");
          const meta = JSON.parse(fs.readFileSync(manifest, "utf8"));
          // GpCode can load skills and MCP servers, not ChatGPT-only app cards.
          if (!installed) {
            const root = path.resolve(entry.source.path);
            const usable = [meta.skills, meta.mcpServers].some((ref) => {
              if (typeof ref !== "string") return false;
              const file = path.resolve(root, ref);
              return file.startsWith(root + path.sep) && fs.existsSync(file);
            });
            if (meta.name !== name || !usable) continue;
          }
          description = clean(meta.description);
        } catch {
          if (!installed) continue;
        }
      }
      items.set(id, {
        id,
        name,
        market,
        description,
        installed,
        enabled: entry.enabled !== false,
        version: clean(entry.version),
        source: clean(entry.source?.url || entry.source?.repo),
      });
    }
  }
  return [...items.values()].sort(
    (a, b) =>
      Number(b.installed) - Number(a.installed) ||
      Number(a.market === directory) - Number(b.market === directory) ||
      a.name.localeCompare(b.name),
  );
}

function pluginStore({ run, confirm, chat }) {
  let busy = false;
  async function list(provider) {
    let registered = false;
    if (provider === "claude") {
      const markets = await run(provider, ["marketplace", "list", "--json"]);
      const found = markets.find((m) => m.name === official);
      if (
        found &&
        !(found.source === "github" && found.repo === repo) &&
        !(
          found.source === "git" &&
          [
            "https://github.com/" + repo,
            "https://github.com/" + repo + ".git",
          ].includes(found.url)
        )
      )
        throw Error("source");
      if (markets.some((m) => m.name === directory)) throw Error("source");
      registered = !!found;
    }
    const data = await run(provider, ["list", "--available", "--json"]);
    let items=normalize(provider,data,registered);
    if(provider==="codex" && chat) {
      items=items.filter(i=>i.installed || require("./chat-plugins").valid(i.name,
        data.available.find(e=>e.pluginId===i.id)?.source?.path));
      await chat(items);
    }
    return {items,registered};
  }
  return async function request(provider, action, id) {
    if (
      !["codex", "claude"].includes(provider) ||
      !["list", "login", "connect", "install", "remove"].includes(action)
    )
      return { error: "invalid" };
    if (busy) return { error: "busy" };
    busy = true;
    try {
      const state = await list(provider);
      if (action === "list") return state;
      if(action==="login") {
        const item=state.items.find(i=>i.id===id);
        if(provider!=="codex" || !chat || item?.name!=="canva" || item.chat!=="login") return {error:"invalid"};
        await chat(state.items,true);
        return {...state,changed:true};
      }
      if (action === "connect") {
        if (provider !== "claude" || state.registered)
          return { error: "invalid" };
        if (!(await confirm(provider, action, { id: repo })))
          return { cancelled: true };
        await run(provider, ["marketplace", "add", repo]);
      } else {
        const item = state.items.find((p) => p.id === id);
        const install = action === "install";
        if (!item || install === item.installed) return { error: "invalid" };
        if (!(await confirm(provider, action, item)))
          return { cancelled: true };
        await run(
          provider,
          provider === "codex"
            ? [install ? "add" : "remove", item.id]
            : [
                install ? "install" : "uninstall",
                item.id,
                "--scope",
                "user",
                ...(install ? [] : ["--keep-data"]),
              ],
        );
      }
      const next = await list(provider);
      if (
        action === "connect"
          ? !next.registered
          : next.items.some((item) => item.id === id && item.installed) !==
            (action === "install")
      )
        return { error: "verify" };
      const added=next.items.find(i=>i.id===id);
      if(action==="install" && added?.chat==="login") {
        try {await chat(next.items,true);} catch { /* Keep the retry button after cancellation. */ }
      }
      return { ...next, changed: true };
    } catch (e) {
      return {
        error:
          e.code === "ENOENT"
            ? "missing"
            : e.message === "source"
              ? "source"
              : e.killed
                ? "timeout"
                : "failed",
      };
    } finally {
      busy = false;
    }
  };
}
module.exports = { cli, pluginStore, normalize };
