const path = require("node:path"),
  os = require("node:os"),
  fs = require("node:fs");
function dataRoot(env = process.env) {
  return (
    env.GPCODE_DATA ||
    path.join(
      env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
      "GpCode",
    )
  );
}
function codexCommand(
  env = process.env,
  exists = fs.existsSync,
  platform = process.platform,
  arch = process.arch,
) {
  if (platform !== "win32") return "codex";
  if (
    env.GPCODE_CODEX_EXE &&
    path.win32.isAbsolute(env.GPCODE_CODEX_EXE) &&
    /\.exe$/i.test(env.GPCODE_CODEX_EXE) &&
    exists(env.GPCODE_CODEX_EXE)
  )
    return env.GPCODE_CODEX_EXE;
  const dirs = [
    ...(env.Path || env.PATH || "").split(";"),
    env.APPDATA && path.win32.join(env.APPDATA, "npm"),
  ].filter(Boolean);
  for (const dir of dirs) {
    if (!path.win32.isAbsolute(dir)) continue;
    const direct = path.win32.join(dir, "codex.exe");
    if (exists(direct)) return direct;
    const pkg = path.win32.join(dir, "node_modules", "@openai", "codex");
    for (const [cpu, target] of arch === "arm64"
      ? [
          ["arm64", "aarch64"],
          ["x64", "x86_64"],
        ]
      : [["x64", "x86_64"]]) {
      for (const root of [
        path.win32.join(pkg, "node_modules", "@openai", "codex-win32-" + cpu),
        pkg,
      ]) {
        const base = path.win32.join(
          root,
          "vendor",
          target + "-pc-windows-msvc",
        );
        for (const file of [
          path.win32.join(base, "codex", "codex.exe"),
          path.win32.join(base, "bin", "codex.exe"),
        ]) {
          if (exists(file)) {
            const key = env.Path ? "Path" : "PATH";
            env[key] = [
              path.win32.dirname(file),
              path.win32.join(base, "path"),
              env[key],
            ]
              .filter(Boolean)
              .join(";");
            return file;
          }
        }
      }
    }
  }
  return "codex.exe";
}
function powershell() {
  return path.win32.join(
    process.env.SystemRoot || "C:\\Windows",
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
}
function useBundledTools(resources, env) {
  const tools = path.win32.join(resources, "tools");
  const key = env.Path ? "Path" : "PATH";
  env[key] = [
    path.win32.join(tools, "codex", "bin"),
    path.win32.join(tools, "codex", "codex-path"),
    path.win32.join(tools, "git", "cmd"),
    env[key],
  ]
    .filter(Boolean)
    .join(";");
}
module.exports = { useBundledTools, dataRoot, codexCommand, powershell };
