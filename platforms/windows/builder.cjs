const fs = require("node:fs"),
  path = require("node:path");
module.exports = {
  appId: "com.gpcode.windows",
  npmRebuild: false,
  asar: false,
  directories: {
    output: "dist/windows",
    buildResources: "platforms/windows/build",
  },
  files: [
    "apps/**/*",
    "packages/core/**/*",
    "packages/workbench/*.js",
    "platforms/windows/*.js",
    "LICENSE",
    "LICENSE-T3-Code",
    "!node_modules/node-pty/{build,third_party,src}/**/*",
    "!node_modules/node-pty/prebuilds/{win32-arm64,darwin-arm64,darwin-x64}/**/*",
    "!node_modules/ace-builds/{src,src-min,src-noconflict}/**/*",
  ],
  win: { target: "nsis", icon: "platforms/windows/build/icon.ico" },
  nsis: { oneClick: true, perMachine: false, createDesktopShortcut: true },
  publish: [
    {
      provider: "github",
      owner: "meliherdem06",
      repo: "GpCode",
      releaseType: "release",
    },
  ],
  artifactName: "GpCode-Windows-${version}-${arch}.${ext}",
  afterPack: async ({ appOutDir }) => {
    const resources = path.join(appOutDir, "resources");
    fs.cpSync(".native/win-runtime", resources, { recursive: true });
    fs.cpSync(".native/tools", path.join(resources, "tools"), {
      recursive: true,
    });
    require("../../packages/workbench/device-hub.cjs")(
      path.join(resources, "app/device-hub"),
      "win32-x64",
    );
    require("../../packages/workbench/compact.cjs").compact(resources,"win32-x64");
    const beta = process.env.GPCODE_BETA;
    if (beta) {
      if (!/^[1-9]\d*$/.test(beta)) throw Error("Invalid beta number");
      const { version } = require("../../package.json");
      fs.writeFileSync(path.join(resources, "gpcode-beta.txt"), `v${version}-beta.${beta}`);
    }
    const { createRequire } = require("node:module");
    const fromApp = createRequire(path.resolve(resources, "app/package.json"));
    for (const dep of ["node-pty", "electron-updater", "ws", "qrcode"]) {
      if (!fromApp.resolve(dep).startsWith(path.resolve(resources) + path.sep))
        throw Error("Missing packaged dependency " + dep);
    }
  },
};
