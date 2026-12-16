const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { Worker, isMainThread, workerData } = require("node:worker_threads");
const { execFileSync } = require("node:child_process");
const { manifest, names, repo } = require("../../apps/desktop/updates");
const { version } = require("../../package.json");
const beta = process.env.GPCODE_BETA;
if (beta && !/^[1-9]\d*$/.test(beta)) throw Error("Invalid beta number");
const releaseVersion = beta ? version + "-beta." + beta : version;
const folder = path.resolve("dist", "release-" + releaseVersion);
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
      files.filter(f=>!beta || f.endsWith(".dmg")).map((f) => digest(f) + "  " + path.basename(f)).join("\n") + "\n";
    if (checks !== fs.readFileSync(sums, "utf8"))
      throw Error("Paket değişmiş. Yeniden imzalayın.");
    run(
      "gh",
      "release",
      "create",
      "v" + releaseVersion,
      ...(beta ? files.filter(f=>f.endsWith(".dmg")) : files),
      ...(beta ? ["--prerelease"] : []),
      sums,
      "--repo",
      repo,
      "--target",
      commit,
      "--title",
      "GpCode " + releaseVersion,
      "--notes",
      [
        "**Kurulum / Install**",
        "[Apple Silicon](https://github.com/" +
          repo +
          "/releases/download/v" +
          releaseVersion +
          "/GpCode-arm64.dmg) · [Intel](https://github.com/" +
          repo +
          "/releases/download/v" +
          releaseVersion +
          "/GpCode-x64.dmg)",
        "DMG’yi açıp GpCode’u Uygulamalar’a sürükleyin.",
        "Open the DMG and drag GpCode to Applications.",
      ].join("\n\n"),
      // The Windows publishing job promotes the release once both feeds exist.
      "--latest=false",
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
  fs.mkdirSync(folder, { recursive: true });
  // Each architecture runs blocking macOS commands in its own worker.
  // Wait for both to finish before writing a manifest or retiring the keychain.
  const results = await Promise.allSettled(
    arches.map((arch) => buildWorker(arch, id)),
  );
  const failures = results.filter((result) => result.status === "rejected");
  if (failures.length)
    throw Error(failures.map((result) => result.reason.message).join("\n"));
  fs.writeFileSync(
    sums,
    files.filter(f=>!beta || f.endsWith(".dmg")).map((f) => digest(f) + "  " + path.basename(f)).join("\n") + "\n",
  );
  fs.writeFileSync(path.join(folder, "commit"), commit);
  console.log("İmzalı ve noter onaylı paketler hazır", folder);
}
function buildWorker(arch, id) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, { workerData: { arch, id } });
    worker.once("error", (error) => reject(Error(arch + ": " + error.message)));
    worker.once("exit", (code) => {
      if (code === 0) resolve();
      else reject(Error(arch + " derlemesi durdu: " + code));
    });
  });
}

async function buildArchitecture(arch, id) {
  const { sign } = await import("@electron/osx-sign");
  const dmg = require("./dmg.cjs");
  const app = path.resolve("dist", "GpCode-darwin-" + arch, "GpCode.app");
  const files = names(arch, version);
  const image = path.join(folder, files.dmg);
  const started = Date.now();
  const progress = (message) =>
    console.log(arch, Math.round((Date.now() - started) / 1000) + "s", message);

  if (beta) fs.writeFileSync(path.join(app,"Contents/Resources/gpcode-beta.txt"),"v"+releaseVersion);
  progress("Uygulama imzalanıyor");
  await sign(require("./sign.cjs").signingOptions(app, id));
  run("codesign", "--verify", "--deep", "--strict", "--verbose=2", app);
  progress("DMG hazırlanıyor");
  dmg.create(app, image);
  run("codesign", "--force", "--sign", id, "--timestamp", image);

  // Apple's notary issues tickets for both the container and its nested app.
  progress("DMG ve uygulama için Apple noter onayı bekleniyor");
  notarize(image);
  progress("Apple onayı alındı, biletler doğrulanıyor");
  for (const target of [image, app]) {
    run("xcrun", "stapler", "staple", target);
    run("xcrun", "stapler", "validate", target);
    run("codesign", "--verify", "--strict", target);
  }
  dmg.verify(image);
  run("spctl", "--assess", "--type", "execute", "--verbose=2", app);
  progress("Güncelleme paketi hazırlanıyor");
  bundleZip(app, path.join(folder, files.zip));
  // Check the archive users actually receive, including nested helper signatures.
  const extracted = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "gp-verify-"));
  try {
    run("ditto", "-x", "-k", path.join(folder, files.zip), extracted);
    const installed = path.join(extracted, "GpCode.app");
    run("codesign", "--verify", "--deep", "--strict", "--verbose=2", installed);
    const executable = path.join(installed, "Contents/MacOS/GpCode");
    if (!require("../../apps/desktop/updates").verify({getPath: () => executable}))
      throw Error("Installed ZIP failed the app's Developer ID verification");
    run("xcrun", "stapler", "validate", installed);
    progress("Extracted ZIP signature and notarization verified");
  } finally {
    fs.rmSync(extracted, {recursive:true, force:true});
  }
  require("./distribution.cjs").metadata(folder, arch, version);
  fs.writeFileSync(
    path.join(folder, files.feed),
    JSON.stringify(manifest(arch, version), null, 2),
  );
  progress("Hazır");
}

if (require.main === module) {
  const task = isMainThread ? main() : buildArchitecture(workerData.arch, workerData.id);
  task.catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
module.exports = { identity };
