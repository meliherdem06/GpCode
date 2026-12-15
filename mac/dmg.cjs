const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const run = (cmd, ...args) =>
  require("node:child_process").execFileSync(cmd, args, { stdio: "inherit" });
function create(app, file) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gp-dmg-"));
  try {
    run("/usr/bin/ditto", app, path.join(tmp, "GpCode.app"));
    fs.symlinkSync("/Applications", path.join(tmp, "Applications"));
    fs.copyFileSync(
      path.join(__dirname, "Finder.layout"),
      path.join(tmp, ".DS_Store"),
    );
    run(
      "hdiutil",
      "create",
      "-ov",
      "-volname",
      "GpCode",
      "-fs",
      "HFS+",
      "-format",
      "ULFO", // LZFSE keeps installer creation fast on macOS.
      "-srcfolder",
      tmp,
      file,
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
function verify(file) {
  run("hdiutil", "verify", file);
  const mount = fs.mkdtempSync(path.join(os.tmpdir(), "gp-mount-"));
  run(
    "hdiutil",
    "attach",
    "-readonly",
    "-nobrowse",
    "-noautoopen",
    "-mountpoint",
    mount,
    file,
  );
  try {
    if (
      fs.readlinkSync(path.join(mount, "Applications")) !== "/Applications" ||
      !fs.existsSync(path.join(mount, ".DS_Store"))
    )
      throw Error("DMG layout");
    run(
      "codesign",
      "--verify",
      "--deep",
      "--strict",
      path.join(mount, "GpCode.app"),
    );
  } finally {
    run("hdiutil", "detach", mount);
  }
}
module.exports = { create, verify };
if (require.main === module) {
  const file = path.resolve("dist/test.dmg");
  create(path.resolve(process.argv[2]), file);
  verify(file);
}
