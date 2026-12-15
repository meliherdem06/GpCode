const fs = require("node:fs"),
  path = require("node:path"),
  { execFileSync } = require("node:child_process");
const { names } = require("../../apps/desktop/updates");
function configure(resources, arch) {
  const bin = path.join(resources, "gp-blockmap");
  fs.copyFileSync(
    path.join(
      path.dirname(require.resolve("app-builder-bin")),
      "mac",
      "app-builder_" + (arch === "arm64" ? "arm64" : "amd64"),
    ),
    bin,
  );
  fs.chmodSync(bin, 0o755);
  fs.writeFileSync(
    path.join(resources, "app-update.yml"),
    JSON.stringify({ updaterCacheDirName: "GpCode-updater-" + arch }),
  );
}
function metadata(folder, arch, version) {
  const { zip, map, channel } = names(arch, version);
  const bin = require("app-builder-bin").appBuilderPath;
  if (path.isAbsolute(bin)) fs.chmodSync(bin, 0o755);
  const { sha512, size } = JSON.parse(
    execFileSync(
      bin,
      ["blockmap", "-i", path.join(folder, zip), "-o", path.join(folder, map)],
      { encoding: "utf8" },
    ),
  );
  if (!sha512 || size !== fs.statSync(path.join(folder, zip)).size)
    throw Error("Invalid blockmap");
  fs.writeFileSync(
    path.join(folder, channel),
    JSON.stringify(
      {
        version,
        files: [{ url: zip, sha512, size }],
        path: zip,
        sha512,
        releaseDate: new Date().toISOString(),
      },
      null,
      2,
    ),
  );
}
module.exports = { configure, metadata };
