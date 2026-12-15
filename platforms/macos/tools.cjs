const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const integrity = {
  arm64:
    "3oTLmYi96o82dAFaxdxj0k1csY1Jw4if54aIrYUB1rE5UWNPv/mLzCQW9R4HjsVkuAOn4PUltYc41IJMDBh/9Q==",
  x64: "bOV0V5q7fUYrZngA2WTbhifGigA1OR4ihub5oBkiokG8uBtoeBoZm7cg4icYQPhqpcB/tuR2doKMa9xZKSFpuQ==",
};
module.exports = function bundle(arch, dest) {
  const cache = path.resolve(__dirname, "../../.native");
  fs.mkdirSync(cache, { recursive: true });
  const version = "0.177.4-darwin-" + arch;
  const archive = path.join(cache, "openai-codex-" + version + ".tgz");
  if (!fs.existsSync(archive))
    execFileSync(
      "npm",
      ["pack", "--ignore-scripts", "--silent", "@openai/codex@" + version],
      { cwd: cache },
    );
  if (
    createHash("sha512").update(fs.readFileSync(archive)).digest("base64") !==
    integrity[arch]
  )
    throw Error("Codex paketi doğrulanamadı: " + archive);
  const prefix =
    "package/vendor/" +
    (arch === "arm64" ? "aarch64" : "x86_64") +
    "-apple-darwin/";
  fs.mkdirSync(dest, { recursive: true });
  const files = ["bin/codex", "bin/codex-code-mode-host", "codex-path/rg"];
  execFileSync("tar", [
    "-xzf",
    archive,
    "-C",
    dest,
    "--strip-components",
    "3",
    ...files.map((f) => prefix + f),
  ]);
  for (const file of files) fs.chmodSync(path.join(dest, file), 0o755);
  for (const file of ["Codex-LICENSE.txt", "Codex-NOTICE.txt"])
    fs.copyFileSync(path.join(__dirname, file), path.join(dest, file));
};
