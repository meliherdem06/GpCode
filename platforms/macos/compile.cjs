const { execFileSync } = require("node:child_process");
const fs = require("node:fs"),
  path = require("node:path");
const root = path.resolve(__dirname, "../..");
function compile(arch, out) {
  const cpu = { arm64: "arm64", x64: "x86_64" }[arch];
  if (!cpu) throw Error("Desteklenmeyen mimari");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  execFileSync(
    "xcrun",
    [
      "swiftc",
      "-swift-version",
      "5",
      "-O",
      "-target",
      cpu + "-apple-macosx12.0",
      "-Xlinker",
      "-sectcreate",
      "-Xlinker",
      "__TEXT",
      "-Xlinker",
      "__info_plist",
      "-Xlinker",
      path.join(__dirname, "voice.plist"),
      path.join(__dirname, "Dictation.swift"),
      "-o",
      out,
    ],
    { stdio: "inherit" },
  );
}
if (process.platform === "darwin") {
  if (process.argv.includes("--dev")) {
    require("./tools.cjs")(process.arch, path.join(root, ".native/codex"));
    try {
      compile(process.arch, path.join(root, ".native/GpDictate"));
    } catch {
      console.warn("Swift derlenemedi. Sistem diktesi kullanılacak.");
    }
  } else
    for (const arch of process.argv.includes("--native")
      ? [process.arch]
      : ["arm64", "x64"]) {
      const contents = path.join(
        root,
        process.argv.includes("--native") ? "dist/dev" : "dist",
        "GpCode-darwin-" + arch,
        "GpCode.app",
        "Contents",
      );
      require("./tools.cjs")(arch, path.join(contents, "Resources/codex"));
      require("./distribution.cjs").configure(path.join(contents, "Resources"), arch);
      require("./workbench.cjs").bundle(path.join(contents, "Resources"), arch);
      require("../../packages/workbench/device-hub.cjs")(
        path.join(contents, "Resources/app/device-hub"),
        arch,
      );
      require("./embedded-simulator.cjs")(path.join(contents, "Resources/app"));
      require("../../packages/workbench/compact.cjs").compact(
        path.join(contents, "Resources"), "darwin-" + arch
      );
      compile(arch, path.join(contents, "Helpers/GpDictate"));
      if (arch === "arm64") {
        const headers = path.resolve(path.dirname(process.execPath), "../include/node");
        fs.accessSync(path.join(headers, "node_api.h"));
        execFileSync("xcrun", [
          "clang", "-bundle", "-undefined", "dynamic_lookup", "-arch", "arm64",
          "-mmacosx-version-min=14.0", "-I", headers, "-framework", "CoreGraphics",
          path.join(__dirname, "ScreenAccess.c"),
          "-o", path.join(contents, "Helpers/GpScreenAccess.node"),
        ], { stdio: "inherit" });
        execFileSync(
          "xcrun",
          [
            "swiftc",
            "-parse-as-library",
            "-O",
            "-target",
            "arm64-apple-macosx14.0",
            path.join(__dirname, "ComputerUse.swift"),
            "-o",
            path.join(contents, "Helpers/GpComputerUse"),
          ],
          { stdio: "inherit" },
        );
      }
      for (const key of [
        "NSMicrophoneUsageDescription",
        "NSSpeechRecognitionUsageDescription",
      ]) {
        const value = execFileSync(
          "plutil",
          [
            "-extract",
            key,
            "raw",
            "-o",
            "-",
            path.join(__dirname, "voice.plist"),
          ],
          { encoding: "utf8" },
        ).trim();
        execFileSync("plutil", [
          "-replace",
          key,
          "-string",
          value,
          path.join(contents, "Info.plist"),
        ]);
      }
    }
}
