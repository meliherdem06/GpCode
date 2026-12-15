// Only run on staged build outputs, before signing. Never edit installed apps.
const fs = require("node:fs");
const path = require("node:path");

function devFile(name) {
  if (/\.(?:map|d\.[cm]?ts|tsbuildinfo)$/.test(name)) return true;
  // The legacy terminal loads the UMD bundle directly from index.html.
  return /^(?:@xterm\/(?:xterm|addon-fit)\/(?:src\/|lib\/[^/]+\.mjs$)|mediabunny\/(?:src\/|dist\/bundles\/mediabunny(?:\.min)?\.mjs$|dist\/bundles\/mediabunny\.min\.cjs$)|node-pty\/(?:src|third_party)\/|zod\/src\/)/.test(
    name,
  );
}
function prune(dir, arch) {
  if (!fs.existsSync(dir)) return 0;
  let bytes = 0;
  function visit(parent, relative) {
    for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
      const name = relative + entry.name;
      const file = path.join(parent, entry.name);
      if (entry.isDirectory()) visit(file, name + "/");
      else if (
        entry.isFile() &&
        !/license|notice|copying|copyright/i.test(entry.name) &&
        (devFile(name) ||
          (name.startsWith("node-pty/prebuilds/") &&
            !name.startsWith("node-pty/prebuilds/" + arch + "/")))
      ) {
        bytes += fs.statSync(file).size;
        fs.unlinkSync(file);
      }
    }
  }
  visit(dir, "");
  return bytes;
}

// The upstream tarball ships two independently signed copies of the same
// Mach-O. Alias them only when every byte before LC_CODE_SIGNATURE agrees.
function unsignedMachO(data) {
  if (data.length < 32 || data.readUInt32LE(0) !== 0xfeedfacf) return;
  for (let i = 0, offset = 32; i < data.readUInt32LE(16); i++) {
    if (offset + 8 > data.length) return;
    const size = data.readUInt32LE(offset + 4);
    if (size < 8 || size > data.length - offset) return;
    if (data.readUInt32LE(offset) === 0x1d && size === 16) {
      const start = data.readUInt32LE(offset + 8);
      if (
        start >= offset + size &&
        start + data.readUInt32LE(offset + 12) === data.length
      )
        return data.subarray(0, start);
    }
    offset += size;
  }
}
function linkRuntime(dir) {
  const alias = path.join(dir, "libonnxruntime.1.31.1.dylib");
  const lib = path.join(dir, "libonnxruntime.1.dylib");
  if (
    !fs.lstatSync(alias, { throwIfNoEntry: false })?.isFile() ||
    !fs.lstatSync(lib, { throwIfNoEntry: false })?.isFile()
  )
    return 0;
  const a = fs.readFileSync(alias),
    b = fs.readFileSync(lib);
  const code = unsignedMachO(a),
    target = unsignedMachO(b);
  if (!code || !target || !code.equals(target)) return 0;
  fs.symlinkSync(path.basename(lib), alias + ".link");
  fs.renameSync(alias + ".link", alias);
  return a.length;
}
function compact(resources, arch) {
  if (!["darwin-arm64", "darwin-x64", "win32-x64"].includes(arch))
    throw Error("Unsupported target");
  const app = path.join(resources, "app"),
    workbench = path.join(resources, "workbench/node_modules");
  if (
    !fs.existsSync(path.join(app, "package.json")) ||
    path.resolve(app) === path.resolve(__dirname, "../..")
  )
    throw Error("Expected a staged GpCode app");
  let removed =
    prune(path.join(app, "node_modules"), arch) + prune(workbench, arch);
  if (arch === "darwin-arm64")
    removed += linkRuntime(
      path.join(workbench, "onnxruntime-node/bin/napi-v6/darwin/arm64"),
    );
  console.log("Removed build-only and duplicate files:", removed, "bytes");
  return removed;
}
module.exports = { compact, linkRuntime, devFile };
