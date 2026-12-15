// Exercise the release signing path on CI without a Developer ID or publication.
const path = require("node:path"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { signingOptions } = require("./sign.cjs");
async function check() {
  const { sign } = await import("@electron/osx-sign");
  for (const arch of ["arm64", "x64"]) {
    const app = path.resolve("dist", "GpCode-darwin-" + arch, "GpCode.app");
    const locales = path.join(
      app,
      "Contents/Frameworks/Electron Framework.framework/Versions/A/Resources",
    );
    const pak = path.join(locales, "lv.lproj/locale.pak");
    const original = fs.readFileSync(pak);
    assert.ok(original.length);
    const opts = signingOptions(app, "-");
    await sign({
      ...opts,
      identityValidation: false,
      optionsForFile: (file) => ({
        ...opts.optionsForFile(file),
        timestamp: "none",
      }),
    });
    assert.deepEqual(fs.readFileSync(pak), original);
    for (const target of [
      app,
      "Contents/Helpers/GpDictate",
      "Contents/Resources/codex/bin/codex",
      "Contents/Resources/runtime/bin/node",
      ...(arch === "arm64"
        ? [
            "Contents/Resources/workbench/t3",
            "Contents/Resources/app/device-hub/vendor/serve-sim/dist/native/serve-sim-native.node",
          ]
        : []),
    ]) {
      execFileSync(
        "codesign",
        ["--verify", "--deep", "--strict", path.resolve(app, target)],
        { stdio: "inherit" },
      );
    }
    console.log(arch, "signed and verified, lv.lproj/locale.pak unchanged");
  }
}
check().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
