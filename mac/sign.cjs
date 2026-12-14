const fs = require("node:fs");
const path = require("node:path");

// osx-sign's binary heuristic includes data files. These must be sealed by
// their enclosing bundle, not passed to codesign as standalone executables.
const machHeaders = new Set([
  0xfeedface,
  0xcefaedfe,
  0xfeedfacf,
  0xcffaedfe, // thin, both byte orders
  0xcafebabe,
  0xbebafeca,
  0xcafebabf,
  0xbfbafeca, // universal
]);
function resourceOnly(target) {
  if (fs.statSync(target).isDirectory()) return false;
  const fd = fs.openSync(target, "r");
  try {
    const header = Buffer.alloc(4);
    return (
      fs.readSync(fd, header, 0, 4, 0) !== 4 ||
      !machHeaders.has(header.readUInt32BE())
    );
  } finally {
    fs.closeSync(fd);
  }
}
function signingOptions(app, identity) {
  const helper = path.join(app, "Contents/Helpers/GpDictate");
  fs.accessSync(helper, fs.constants.X_OK);
  return {
    app,
    identity,
    platform: "darwin",
    ignore: [resourceOnly],
    preAutoEntitlements: false,
    preEmbedProvisioningProfile: false,
    optionsForFile: (target) => ({
      hardenedRuntime: true,
      ...(target === helper
        ? { entitlements: ["com.apple.security.device.audio-input"] }
        : {}),
    }),
  };
}
module.exports = { resourceOnly, signingOptions };
