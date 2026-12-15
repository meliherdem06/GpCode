// Run against an otherwise unused Simulator on GitHub's macOS runner.
const path = require("node:path"),
  assert = require("node:assert/strict");
const { discover, control } = require(
  path.resolve(process.argv[2], "packages/core/devices.js"),
);
const hub = require(path.resolve(process.argv[2], "packages/core/ios-hub.js"));
(async () => {
  const { devices, warnings } = await discover();
  const d = devices.find(
    (x) => x.kind === "ios" && !x.on && x.label.includes("iPhone"),
  );
  assert.ok(d, "iPhone Simulator unavailable: " + warnings.join(" "));
  try {
    console.log("Boot", d.label);
    await control(d, "boot");
    assert.equal(d.on, true);
    console.log("Device booted, requesting first frame");
    const frame = await control(d, "screen");
    assert.match(frame, /^data:image\/(png|jpeg);base64,/);
    assert.ok(frame.length > 512);
    console.log("Frame received, reopening device");
    await control(d, "boot");
    assert.ok((await discover()).devices.find((x) => x.id === d.id)?.on);
  } finally {
    try {
      if (d.on) await control(d, "shutdown");
    } finally {
      hub.close();
    }
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
