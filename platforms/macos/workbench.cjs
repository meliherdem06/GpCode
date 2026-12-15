// MIT-licensed T3 Code 0.1.16 server and web client, pinned together.
// Keep all UI changes narrow and fail the build if upstream markup changes.
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { execFileSync: exec } = require("node:child_process");
const {patchClient}=require("../../packages/workbench/client.cjs");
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
  const pkg = arch === "arm64" ? "node-bin-darwin-arm64" : "node-darwin-x64";
  const node = path.join(cache, pkg + "-24.22.3.tgz");
  if (!fs.existsSync(node))
    exec("npm", ["pack", "--silent", "--ignore-scripts", pkg + "@24.22.3"], {
      cwd: cache,
    });
  verify(
    node,
    "sha512",
    arch === "arm64"
      ? "tjsyoDGM6Y6egt+h/tWxm53rQpAjCqiIDce/3YxdEgAQXlZDiO3uqVAT7G8f4k6lMVrso5+bh5PQ1phZFzuPZA=="
      : "nJFvm006dr8PGP/UuwG5wE0BLfbE+MapoxoKCVHIW2varV4N1SJ9S8lbxjaqwjQFUx0DJM5itZUxKjRUgO9lVA==",
  );
  const runtime = path.join(resources, "runtime");
  fs.mkdirSync(runtime, { recursive: true });
  exec("tar", [
    "-xzf",
    node,
    "-C",
    runtime,
    "--strip-components",
    "1",
    "package/LICENSE",
    "package/bin/node",
  ]);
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
