const path = require("node:path");
function supported(platform, arch) {
  return (
    (platform === "darwin" && arch === "arm64") ||
    (platform === "win32" && arch === "x64")
  );
}
function launchOptions(resources, env, platform = process.platform) {
  const windows = platform === "win32",
    p = windows ? path.win32 : path.posix;
  const tools = windows ? p.join(resources, "tools") : resources;
  const old = env.Path || env.PATH;
  if (windows)
    for (const key of Object.keys(env))
      if (key.toLowerCase() === "path") delete env[key];
  env.PATH = [
    p.join(resources, "runtime/bin"),
    p.join(tools, "codex/bin"),
    p.join(tools, "codex/codex-path"),
    ...(windows
      ? [p.join(tools, "git/cmd"), old]
      : [old, "/opt/homebrew/bin", "/usr/local/bin"]),
  ]
    .filter(Boolean)
    .join(p.delimiter);
  return {
    exe: p.join(resources, "workbench", windows ? "t3.exe" : "t3"),
    fd: windows ? 0 : 3,
    stdio: windows
      ? ["pipe", "ignore", "ignore"]
      : ["ignore", "ignore", "ignore", "pipe"],
  };
}
module.exports = { supported, launchOptions };
