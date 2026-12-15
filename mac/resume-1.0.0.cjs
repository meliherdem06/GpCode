// GpCode 1.0.0 recovery for the interrupted x64 DMG submission only.
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const exec = require("node:child_process").execFileSync;
const run = (cmd, ...args) => exec(cmd, args, { stdio: "inherit" });
const read = (cmd, ...args) =>
  exec(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
const commit = "62e82caf79e8291fb8a6ac857f7f20bada29fb3c";
const root = process.cwd(),
  version = "1.0.0",
  dir = path.join(root, "dist", "release-" + version);
const local = (name) => path.join(dir, name);
const sum = (file, alg = "sha256", enc = "hex") =>
  crypto.createHash(alg).update(fs.readFileSync(file)).digest(enc);
assert.equal(process.platform, "darwin");
assert.equal(
  read("git", "rev-parse", "HEAD"),
  commit,
  "Derleme sürümü farklı.",
);
assert.equal(
  read("git", "status", "--porcelain"),
  "",
  "Çalışma klasöründe değişiklik var.",
);
assert.equal(
  read("gh", "api", "repos/meliherdem06/GpCode/commits/main", "--jq", ".sha"),
  commit,
);
const { names, manifest } = require(path.join(root, "updates.js"));
const files = [];
read(
  "xcrun",
  "notarytool",
  "history",
  "--keychain-profile",
  "GpCode",
  "--output-format",
  "json",
);
function verifyApp(app, arch) {
  run(
    "codesign",
    "--verify",
    "--deep",
    "--strict",
    '-R=anchor apple generic and certificate leaf[subject.OU] = "W2S5HW9GBG" and identifier "com.gpcode.desktop"',
    app,
  );
  const contents = path.join(app, "Contents");
  run(
    "lipo",
    path.join(contents, "MacOS/GpCode"),
    "-verify_arch",
    arch === "arm64" ? "arm64" : "x86_64",
  );
  const resources = path.join(contents, "Resources/app");
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(resources, "package.json"))).version,
    version,
  );
  for (const file of read(
    "git",
    "ls-files",
    "--",
    "*.js",
    "*.cjs",
    "*.html",
    "*.css",
  ).split("\n")) {
    if (file.startsWith("mac/") || file.endsWith(".test.js")) continue;
    assert.equal(
      sum(path.join(resources, file)),
      sum(path.resolve(file)),
      file,
    );
  }
  for (const rel of [
    "device-hub/vendor/serve-sim/dist/serve-sim.js",
    "node_modules/agent-device/dist/src/simulator.js",
    "node_modules/agent-device/dist/src/system-surface-foreground.js",
  ]) {
    assert.doesNotMatch(
      fs.readFileSync(path.join(resources, rel), "utf8"),
      /J\.run\("\/usr\/bin\/open",Q\)|`-g`,`-a`,`Simulator`/,
      "Eski simülatör paketi",
    );
  }
  return sum(path.join(contents, "_CodeSignature/CodeResources"));
}
for (const arch of ["arm64", "x64"]) {
  const f = names(arch, version),
    image = local(f.dmg),
    zip = local(f.zip);
  console.log("Paket kontrolü", arch);
  const info = JSON.parse(fs.readFileSync(local(f.channel)));
  assert.equal(info.files[0].url, f.zip);
  assert.equal(info.files[0].sha512, sum(zip, "sha512", "base64"));
  assert.equal(
    JSON.parse(
      require("node:zlib").gunzipSync(fs.readFileSync(local(f.map))),
    ).files[0].sizes.reduce((a, b) => a + b, 0),
    fs.statSync(zip).size,
  );
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gp-resume-"));
  try {
    run("ditto", "-x", "-k", zip, tmp);
    const app = path.join(tmp, "GpCode.app");
    run("xcrun", "stapler", "validate", app);
    const seal = verifyApp(app, arch);
    run("codesign", "--verify", "--strict", image);
    const mount = path.join(tmp, "mount");
    fs.mkdirSync(mount);
    run(
      "hdiutil",
      "attach",
      "-readonly",
      "-nobrowse",
      "-noautoopen",
      "-mountpoint",
      mount,
      image,
    );
    try {
      assert.equal(
        fs.readlinkSync(path.join(mount, "Applications")),
        "/Applications",
      );
      assert.equal(verifyApp(path.join(mount, "GpCode.app"), arch), seal);
    } finally {
      run("hdiutil", "detach", mount);
    }
  } finally {
    if (!fs.existsSync(path.join(tmp, "mount", "GpCode.app")))
      fs.rmSync(tmp, { recursive: true, force: true });
  }
  if (arch === "x64") {
    console.log("Intel DMG için Apple onayı bekleniyor…");
    const result = JSON.parse(
      read(
        "xcrun",
        "notarytool",
        "submit",
        image,
        "--keychain-profile",
        "GpCode",
        "--wait",
        "--output-format",
        "json",
      ),
    );
    console.log(result.id, result.status);
    assert.equal(result.status, "Accepted");
    run("xcrun", "stapler", "staple", image);
  }
  run("xcrun", "stapler", "validate", image);
  run("codesign", "--verify", "--strict", image);
  run("hdiutil", "verify", image);
  fs.writeFileSync(
    local(f.feed),
    JSON.stringify(manifest(arch, version), null, 2),
  );
  files.push(...Object.values(f));
}
fs.writeFileSync(
  local("SHA256SUMS"),
  files.map((f) => sum(local(f)) + "  " + f).join("\n") + "\n",
);
fs.writeFileSync(local("commit"), commit);
run("npm", "run", "publish:mac");
