// Patch only the packaged copies. Keep CoreSimulator boot, XCTest and the
// stream running, but never launch a second Apple device UI for GpCode.
const fs = require("node:fs");
const path = require("node:path");
function embeddedSimulator(app) {
  const agent = "node_modules/agent-device/dist/src/";
  const edits = [
    [
      "device-hub/vendor/serve-sim/dist/serve-sim.js",
      'J.run("/usr/bin/open",Q)',
    ],
    [
      agent + "simulator.js",
      'await m(`open`,[`-g`,`-a`,`Simulator`],{allowFailure:!0,signal:e.signal,timeoutMs:f})',
    ],
    [
      agent + "system-surface-foreground.js",
      'await e.commands.run({executable:`open`,args:[`-g`,`-a`,`Simulator`],allowFailure:!0,timeoutMs:1e4},t)',
    ],
  ];
  for (const [rel, launch] of edits) {
    const file = path.join(app, rel);
    const src = fs.readFileSync(file, "utf8");
    if (src.split(launch).length !== 2)
      throw Error("Simulator launch code changed in " + rel);
    fs.writeFileSync(file, src.replace(launch, "void 0"));
  }
}
module.exports = embeddedSimulator;
