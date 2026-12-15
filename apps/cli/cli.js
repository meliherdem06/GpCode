#!/usr/bin/env node
const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os");
const { spawnSync } = require("node:child_process");
const { Client } = require("../../packages/core/codex");
async function main() {
  const [op, ...args] = process.argv.slice(2);
  if (["help", "--help", "-h"].includes(op))
    return console.log(
      "gpcode [accounts | switch N | login | limits | models | --model MODEL | resume]",
    );
  const root =
    process.env.GPCODE_DATA ||
    (process.platform === "win32"
      ? require("../../platforms/windows/platform").dataRoot()
      : path.join(os.homedir(), "Library/Application Support/gpcode"));
  const file = path.join(root, "profiles.json"),
    selection = path.join(root, "cli-profile");
  const accounts = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, "utf8"))
    : [];
  if (!accounts.length)
    throw Error("Önce GpCode masaüstünde bir profil oluştur.");
  const id = fs.existsSync(selection) && fs.readFileSync(selection, "utf8");
  const selected = accounts.find((p) => p.id === id) || accounts[0];
  if (op === "accounts")
    return accounts.forEach((p, i) =>
      console.log(p === selected ? "*" : " ", i + 1, p.label),
    );
  if (op === "switch") {
    const account = accounts[Number(args[0]) - 1];
    if (!account) throw Error("Hesap numarası geçersiz");
    fs.writeFileSync(selection, account.id, { mode: 0o600 });
    return console.log(account.label);
  }
  if (selected.provider && op !== "limits")
    throw Error(
      "Claude ve Gemini oturumları için masaüstü uygulamasını kullan.",
    );
  function home(p) {
    if (!/^[0-9a-f-]{36}$/.test(p.id)) throw Error("Profil kimliği geçersiz");
    const dir = path.join(root, "codex", p.id);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    return dir;
  }
  if (op === "models" || op === "limits") {
    for (const p of op === "models" ? [selected] : accounts) {
      if (p.provider) continue;
      const c = new Client(home(p), () => {});
      try {
        await c.ready;
        console.log(p.label, c.state.status);
        if (op === "models")
          for (const m of c.state.models) console.log(m.id, m.label);
        else
          for (const l of c.state.limits)
            console.log(
              l.name,
              l.minutes ? l.minutes + " dk" : "",
              "%" + l.remaining + " kaldı",
              l.reset ? new Date(l.reset).toLocaleString() : "",
            );
      } finally {
        c.fail("done");
      }
    }
    return;
  }
  const env = { ...process.env, CODEX_HOME: home(selected) };
  for (const key of ["OPENAI_API_KEY", "CODEX_API_KEY", "CODEX_ACCESS_TOKEN"])
    delete env[key];
  const result = spawnSync(
    require("../../platforms/windows/platform").codexCommand(env),
    ["-c", 'cli_auth_credentials_store="file"', ...process.argv.slice(2)],
    { env, stdio: "inherit" },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
