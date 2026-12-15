const { discover, control, run } = require("./devices");
const os = require("node:os"),
  path = require("node:path");
const sessions = new Map();
function close(id) {
  for (const [key, s] of sessions)
    if (!id || s.id === id) {
      sessions.delete(key);
      s.pty.kill();
    }
}
function terminal(id, cwd, home, op, d, emit) {
  const key = id + ":" + d.tab;
  const s = sessions.get(key);
  if (op === "start" && !s) {
    const env = { ...process.env, TERM: "xterm-256color", CODEX_HOME: home };
    for (const k of [
      "OPENAI_API_KEY",
      "CODEX_API_KEY",
      "CODEX_ACCESS_TOKEN",
      "ELECTRON_RUN_AS_NODE",
    ])
      delete env[k];
    const pty = require("node-pty").spawn(
      process.platform === "win32"
        ? require("../../platforms/windows/platform").powershell()
        : os.userInfo().shell || "/bin/zsh",
      process.platform === "win32" ? ["-NoLogo", "-NoProfile"] : ["-l"],
      { cwd, env, name: "xterm-256color", cols: 90, rows: 20 },
    );
    sessions.set(key, { id, pty });
    pty.onData((text) => emit(id, d.tab, text));
    pty.onExit(() => {
      if (sessions.get(key)?.pty === pty) sessions.delete(key);
      emit(id, d.tab, null);
    });
  } else if (s) {
    if (op === "input") s.pty.write(d.text);
    if (
      op === "resize" &&
      [d.cols, d.rows].every((n) => Number.isInteger(n) && n > 0 && n < 2000)
    )
      s.pty.resize(d.cols, d.rows);
    if (op === "close") s.pty.kill();
  }
}
const devices = new Map();
async function work(win, p, home, d) {
  const cwd = p.folder || os.homedir();
  const confirm = (message) =>
    require("electron").dialog.showMessageBoxSync(win, {
      message,
      detail: cwd,
      buttons: ["Vazgeç", "Onayla"],
      cancelId: 0,
    }) === 1;
  if (d.kind === "term")
    return terminal(p.id, cwd, home, d.op, d, (...args) => {
      if (!win.isDestroyed()) win.webContents.send("terminal", ...args);
    });
  if (d.kind === "device") {
    if (d.op === "list") {
      const result = await discover();
      if (
        result.devices.some((d) => d.physical) &&
        !confirm(
          "ADB ile bağlı fiziksel cihazların ekranını görüntülemeye ve kontrolüne izin verilsin mi?",
        )
      )
        result.devices = result.devices.filter((d) => !d.physical);
      devices.set(p.id, result.devices);
      return result;
    }
    const device = devices.get(p.id)?.[d.index];
    if (d.op === "shutdown" && !confirm(device?.label + " kapatılsın mı?"))
      return;
    return control(device, d.op, d);
  }
  if (!p.folder) throw Error("Önce proje klasörü seç");
  if (d.kind === "git") {
    const git = (...args) =>
      run("git", ["--no-pager", ...args], { cwd, timeout: 60000 });
    if (
      d.op === "stage" &&
      confirm("Yeni dosyalar dahil tüm değişiklikler hazırlansın mı?")
    )
      await git("add", "-A");
    if (
      d.op === "commit" &&
      d.message.trim() &&
      confirm("Hazırlanan değişiklikler kaydedilsin mi? " + d.message)
    )
      await git("commit", "-m", d.message);
    if (d.op === "push" && confirm("Geçerli dal uzak depoya gönderilsin mi?"))
      await git("push", "-u", "origin", "HEAD");
    if (d.op === "worktree") {
      const branch = d.branch.trim();
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(branch))
        throw Error("Dal adında harf, rakam, - veya _ kullan");
      const root = (await git("rev-parse", "--show-toplevel")).trim();
      const target = root + "-" + branch;
      if (!confirm("Yeni dal ve çalışma klasörü oluşturulsun mu? " + target))
        return "";
      await git("worktree", "add", "-b", branch, target, "HEAD");
      return "Proje aç ile bu klasörü seçebilirsin: " + target;
    }
    if (d.op === "log") return git("log", "-100", "--oneline", "--decorate");
    if (d.op === "compare") {
      const base = d.branch?.trim() || "main";
      if (!/^[a-zA-Z0-9_][a-zA-Z0-9_./-]*$/.test(base) || base.includes(".."))
        throw Error("Geçersiz dal");
      return git("diff", "--no-ext-diff", base + "...HEAD", "--");
    }
    if (d.op === "pr") return run("gh", ["pr", "create", "--web"], { cwd });
    return (
      (await git("status", "--short", "--branch")) +
      "\n" +
      (await git("diff", "--no-ext-diff", "--stat")) +
      "\n" +
      (await git("diff", "--no-ext-diff")) +
      "\nHazırlananlar\n" +
      (await git("diff", "--no-ext-diff", "--cached"))
    );
  }
  if (d.kind === "file") {
    const fs = require("node:fs/promises");
    const file = await fs.realpath(path.resolve(cwd, d.file || "."));
    const rel = path.relative(await fs.realpath(cwd), file);
    if (rel.startsWith("..") || path.isAbsolute(rel))
      throw Error("Klasör dışında");
    const stat = await fs.stat(file);
    if (stat.isDirectory())
      return {
        entries: (await fs.readdir(file, { withFileTypes: true }))
          .filter(
            (e) =>
              !e.isSymbolicLink() && ![".git", "node_modules"].includes(e.name),
          )
          .map((e) => ({
            file: path.join(rel, e.name),
            dir: e.isDirectory(),
            name: e.name,
          })),
      };
    if (!stat.isFile() || stat.size > 512000) throw Error("Dosya çok büyük");
    return { text: require("./review").source(cwd, d.file).text };
  }
}
module.exports = {
  work,
  terminal,
  close,
  selected: (id, index) => devices.get(id)?.[index],
};
