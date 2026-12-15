// Use the device server from T3 Code's pinned Expo Device Hub. No runtime npm install.
const fs = require("node:fs"),
  path = require("node:path"),
  { execFileSync } = require("node:child_process"),
  { createHash } = require("node:crypto");
const version = "0.26.1";
module.exports = function bundle(dest, arch) {
  const cache = path.resolve(__dirname, "../../.native");
  fs.mkdirSync(cache, { recursive: true });
  const tgz = path.join(cache, "expo-device-hub-" + version + ".tgz");
  if (!fs.existsSync(tgz) && process.platform === "win32") {
    execFileSync(
      process.execPath,
      [
        process.env.npm_execpath,
        "pack",
        "--silent",
        "--ignore-scripts",
        "expo-device-hub@" + version,
      ],
      { cwd: cache },
    );
  }
  if (!fs.existsSync(tgz))
    execFileSync(
      "npm",
      ["pack", "--silent", "--ignore-scripts", "expo-device-hub@" + version],
      { cwd: cache },
    );
  if (
    createHash("sha512").update(fs.readFileSync(tgz)).digest("base64") !==
    "TpGCGXt8iOpAI0JJ1kiMGiYjy9pc06LrytZDJx+toQF7qy/utTGUblCUgr5wLr8PN11fQ7c9ZSQzMqP5Ff7OOg=="
  )
    throw Error("Expo Device Hub paketi doğrulanamadı.");
  const files = [
    "LICENSE",
    "dist/server/index.mjs",
    "dist/server/cli.mjs",
    "vendor/serve-sim/dist/serve-sim.js",
    "vendor/serve-sim/dist/simax",
    "vendor/serve-emu/LICENSE",
    "vendor/serve-emu/dist",
    "vendor/serve-sim/LICENSE",
    "vendor/serve-sim/NOTICE",
    "vendor/serve-sim/dist/middleware.js",
  ];
  if (arch === "arm64")
    files.push("vendor/serve-sim/dist/native", "vendor/serve-sim/dist/bin");
  fs.mkdirSync(dest, { recursive: true });
  execFileSync("tar", [
    "-xzf",
    tgz,
    "-C",
    dest,
    "--strip-components",
    "1",
    ...files.map((f) => "package/" + f),
  ]);
  // A freshly created Simulator has no boot timestamp. Preserve the iOS
  // availability filter, but make first boot possible directly in the panel.
  const entry = path.join(dest, "dist/server/index.mjs");
  const src = fs.readFileSync(entry, "utf8");
  const marker =
    "lastUsedAt: latestTimestamp(device.lastUsedAt, device.lastBootedAt)";
  if (src.split(marker).length !== 2)
    throw Error("Unexpected Simulator listing");
  fs.writeFileSync(entry, src.replace(marker, marker + " ?? 0"));
  // Preserve the Android streaming components on Windows.
  const emu = path.join(dest, "vendor/serve-emu/dist");
  if (arch !== "win32-x64")
    for (const f of fs.readdirSync(emu, { recursive: true }))
      if (!f.endsWith(".js") && fs.statSync(path.join(emu, f)).isFile())
        fs.unlinkSync(path.join(emu, f));
  fs.writeFileSync(
    path.join(dest, "package.json"),
    JSON.stringify({ name: "expo-device-hub", version, type: "module" }),
  );
};
