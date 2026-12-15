// Launch the real GpCode bundle so Finder, Dock and menus agree on its identity.
const { execFileSync } = require("node:child_process");
if (process.platform !== "darwin") throw Error("macOS gerekli");
const arch = process.arch;
const script = require("../../package.json")
  .scripts.mac.replace("--out=dist", "--out=dist/dev --ignore='^/dist/'")
  .replace("--arch=arm64,x64", "--arch=" + arch);
execFileSync("/bin/sh", ["-c", script], { stdio: "inherit" });
execFileSync(process.execPath, ["platforms/macos/compile.cjs", "--native"], {
  stdio: "inherit",
});
execFileSync(
  "open",
  ["-n", "-W", "dist/dev/GpCode-darwin-" + arch + "/GpCode.app"],
  { stdio: "inherit" },
);
