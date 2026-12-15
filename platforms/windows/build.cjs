const { execFileSync, spawn } = require("node:child_process");
const { build, Platform, Arch } = require("electron-builder");
async function pack() {
  if (process.platform !== "win32")
    throw Error("Build on Windows x64 with Node 24");
  const start = process.env.npm_lifecycle_event === "start";
  execFileSync(
    require("./platform").powershell(),
    ["-NoProfile", "-File", "platforms/windows/scripts/tools.ps1"],
    { stdio: "inherit" },
  );
  require("../../packages/workbench/client.cjs").patchClient(
    ".native/win-runtime/workbench/client",
  );
  const target = start || process.argv.includes("--dir") ? "dir" : "nsis";
  await build({
    targets: Platform.WINDOWS.createTarget([target], Arch.x64),
    config: require("./builder.cjs"),
    publish: "never",
  });
  if (start)
    spawn("dist/windows/win-unpacked/GpCode.exe", [], { stdio: "inherit" });
}
pack().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
