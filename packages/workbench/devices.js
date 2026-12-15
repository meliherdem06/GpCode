// Inlined into the bundled client. Keep this function free of Node imports.
function selectVirtual(devices, hosts, platform) {
  const local = devices.filter(
    (device) =>
      device.platform === platform &&
      !device.physical &&
      device.supported !== false &&
      hosts.some((host) => host.id === device.hostId && host.kind === "local"),
  );
  const phone = (device) =>
    platform === "ios"
      ? /iphone/i.test(device.name)
      : /pixel|phone/i.test(device.name);
  return (
    local.find((device) => device.booted && phone(device)) ||
    local.find((device) => device.booted) ||
    local.find(phone) ||
    local[0]
  );
}
async function isAndroidProject(cwd) {
  const path = require("node:path"),
    fs = require("node:fs/promises");
  if (typeof cwd !== "string" || !path.isAbsolute(cwd) || cwd.includes("\0"))
    return false;
  for (const root of [cwd, path.join(cwd, "android")]) {
    for (const entry of [
      "AndroidManifest.xml",
      "app/src/main/AndroidManifest.xml",
      "src/main/AndroidManifest.xml",
    ]) {
      try {
        if ((await fs.stat(path.join(root, entry))).isFile()) return true;
      } catch {}
    }
  }
  return false;
}
module.exports = { selectVirtual, isAndroidProject };
