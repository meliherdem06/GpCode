const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { manifest, names, repo } = require("../updates");
const { version } = require("../package.json");
const folder = path.resolve("dist", "release-" + version);
const profile = process.env.GPCODE_NOTARY_PROFILE || "GpCode";
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: "inherit" });
const read = (cmd, ...args) =>
  execFileSync(cmd, args, { encoding: "utf8" }).trim();
const git = (...args) => read("git", ...args);
function identity(list, choice) {
  const ids = [
    ...list.matchAll(/([0-9A-F]{40})\s+"(Developer ID Application: [^"]+)"/gi),
  ].filter(([, hash, name]) => !choice || [hash, name].includes(choice));
  if (ids.length !== 1)
    throw Error(
      "Developer ID Application sertifikasını ve özel anahtarı kontrol edin. Birden fazla sertifika varsa GPCODE_IDENTITY değişkenini sertifikanın SHA-1 değeriyle ayarlayın.",
    );
  return ids[0][1];
}
function bundleZip(app, file) {
  fs.rmSync(file, { force: true });
  run("ditto", "-c", "-k", "--keepParent", app, file);
}
function digest(file) {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(file))
    .digest("hex");
}
function notarize(file) {
  const result = JSON.parse(
    read(
      "xcrun",
      "notarytool",
      "submit",
      file,
      "--keychain-profile",
      profile,
      "--wait",
      "--output-format",
      "json",
    ),
  );
  if (result.status !== "Accepted")
    throw Error(
      "Apple onayı alınamadı. xcrun notarytool log " +
        result.id +
        " --keychain-profile " +
        profile,
    );
}
async function main() {
  if (process.platform !== "darwin")
    throw Error("İmzalama için bu komutu Mac’te çalıştırın.");
  if (git("status", "--porcelain"))
    throw Error("Sürüm için değişiklikleri önce Git’e kaydedin.");
  const commit = git("rev-parse", "HEAD");
  const arches = ["arm64", "x64"];
  const files = arches.flatMap((a) => {
    return Object.values(names(a, version)).map((name) =>
      path.join(folder, name),
    );
  });
  const sums = path.join(folder, "SHA256SUMS");
  if (process.argv.includes("--publish")) {
    if (
      fs.readFileSync(path.join(folder, "commit"), "utf8") !== commit ||
      git(
        "ls-remote",
        "https://github.com/" + repo + ".git",
        "refs/heads/main",
      ).split(/\s/)[0] !== commit
    )
      throw Error("İmzalanmış derleme ve GitHub main aynı commit olmalı.");
    const checks =
      files.map((f) => digest(f) + "  " + path.basename(f)).join("\n") + "\n";
    if (checks !== fs.readFileSync(sums, "utf8"))
      throw Error("Paket değişmiş. Yeniden imzalayın.");
    run(
      "gh",
      "release",
      "create",
      "v" + version,
      ...files,
      sums,
      "--repo",
      repo,
      "--target",
      commit,
      "--title",
      "GpCode " + version,
      "--notes",
      [
        "**Kurulum / Install**",
        "[Apple Silicon](https://github.com/" +
          repo +
          "/releases/download/v" +
          version +
          "/GpCode-arm64.dmg) · [Intel](https://github.com/" +
          repo +
          "/releases/download/v" +
          version +
          "/GpCode-x64.dmg)",
        "DMG’yi açıp GpCode’u Uygulamalar’a sürükleyin.",
        "Open the DMG and drag GpCode to Applications.",
      ].join("\n\n"),
      "--latest",
    );
    return;
  }
  const id = identity(
    read("security", "find-identity", "-v", "-p", "codesigning"),
    process.env.GPCODE_IDENTITY,
  );
  read(
    "xcrun",
    "notarytool",
    "history",
    "--keychain-profile",
    profile,
    "--output-format",
    "json",
  );
  run("npm", "test");
  run("npm", "run", "mac");
  const { sign } = await import("@electron/osx-sign");
  fs.mkdirSync(folder, { recursive: true });
  for (const arch of arches) {
    const app = path.resolve("dist", "GpCode-darwin-" + arch, "GpCode.app");
    const { zip, feed } = names(arch, version);
    const file = path.join(folder, zip);
    await sign(require("./sign.cjs").signingOptions(app, id));
    run("codesign", "--verify", "--deep", "--strict", "--verbose=2", app);
    bundleZip(app, file);
    notarize(file);
    run("xcrun", "stapler", "staple", app);
    run("xcrun", "stapler", "validate", app);
    run("spctl", "--assess", "--type", "execute", "--verbose=2", app);
    bundleZip(app, file);
    require("./distribution.cjs").metadata(folder, arch, version);
    const image = path.join(folder, names(arch, version).dmg);
    const dmg = require("./dmg.cjs");
    dmg.create(app, image);
    run("codesign", "--force", "--sign", id, "--timestamp", image);
    notarize(image);
    run("xcrun", "stapler", "staple", image);
    run("xcrun", "stapler", "validate", image);
    run("codesign", "--verify", "--strict", image);
    dmg.verify(image);
    fs.writeFileSync(
      path.join(folder, feed),
      JSON.stringify(manifest(arch, version), null, 2),
    );
  }
  fs.writeFileSync(
    sums,
    files.map((f) => digest(f) + "  " + path.basename(f)).join("\n") + "\n",
  );
  fs.writeFileSync(path.join(folder, "commit"), commit);
  console.log("İmzalı ve noter onaylı paketler hazır", folder);
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = { identity };
