const fs = require("node:fs");
for (const arch of ["arm64", "x64"]) {
  const file =
    "node_modules/node-pty/prebuilds/darwin-" + arch + "/spawn-helper";
  if (fs.existsSync(file)) fs.chmodSync(file, 0o755);
}
