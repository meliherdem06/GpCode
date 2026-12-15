// MIT-licensed T3 Code 0.1.16 server and web client, pinned together.
// Keep all UI changes narrow and fail the build if upstream markup changes.
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { execFileSync: exec } = require("node:child_process");
const { patchClient } = require("../../packages/workbench/client.cjs");
const cache = path.resolve(__dirname, "../../.native");
function verify(file, algorithm, expected) {
  const digest = crypto
    .createHash(algorithm)
    .update(fs.readFileSync(file))
    .digest(algorithm === "sha256" ? "hex" : "base64");
  if (digest !== expected) throw Error("Paket doğrulanamadı: " + file);
}
function bundle(resources, arch) {
  fs.mkdirSync(cache, { recursive: true });
  // Electron already embeds Node. Keep a node executable on the private
  // PATH for the device hub, agent-device and their subprocesses.
  const bin = path.join(resources, "runtime/bin");
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(
    path.join(bin, "node"),
    '#!/bin/sh\nexport ELECTRON_RUN_AS_NODE=1\nexec "${0%/*}/../../../MacOS/GpCode" "$@"\n',
    { mode: 0o755 },
  );
  if (arch !== "arm64") return;
  const name = "t3-0.1.16-darwin-arm64.tar.gz",
    file = path.join(cache, name);
  if (!fs.existsSync(file)) {
    const tmp = file + "." + process.pid;
    exec(
      "curl",
      [
        "-fLsS",
        "--retry",
        "3",
        "--proto",
        "=https",
        "https://github.com/pingdotgg/t3code/releases/download/v0.1.16/" + name,
        "-o",
        tmp,
      ],
      { stdio: "inherit" },
    );
    verify(
      tmp,
      "sha256",
      "a9cb55a39c98e7d135e966edccc222a08c7ddba23c950e6730a3e045efd714b1",
    );
    fs.renameSync(tmp, file);
  }
  verify(
    file,
    "sha256",
    "a9cb55a39c98e7d135e966edccc222a08c7ddba23c950e6730a3e045efd714b1",
  );
  const dest = path.join(resources, "workbench");
  fs.mkdirSync(dest, { recursive: true });
  exec("tar", ["-xzf", file, "-C", dest, "--strip-components", "1"]);
  fs.copyFileSync(
    path.resolve(__dirname, "../../LICENSE-T3-Code"),
    path.join(dest, "LICENSE"),
  );
  patchClient(path.join(dest, "client"));
}
module.exports = { bundle, patchClient };
