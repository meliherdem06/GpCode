const { execFileSync, spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const path = require("node:path");
const assert = require("node:assert/strict");

module.exports = async function checkWindow(resources, temp) {
  const helper = path.join(resources, "../Helpers/GpComputerUse");
  function run(request) {
    const result = JSON.parse(
      execFileSync(helper, { input: JSON.stringify(request), timeout: 20000 }),
    );
    if (result.error) throw Error(result.error);
    return result;
  }
  const permissions = run({ action: "permissions", window: 0 });
  assert.equal(typeof permissions.screen, "boolean");
  assert.equal(typeof permissions.accessibility, "boolean");
  console.log("Packaged window helper permissions", permissions);
  if (!permissions.screen || !permissions.accessibility) {
    console.log(
      "SKIP native screenshot, typing and click: macOS user consent required",
    );
    return;
  }
  const exe = path.join(temp, "check-window");
  execFileSync("xcrun", [
    "swiftc",
    path.join(__dirname, "check-window.swift"),
    "-o",
    exe,
  ]);
  const fixture = spawn(exe, [], {
    stdio: ["ignore", "pipe", "inherit"],
    timeout: 90000,
  });
  try {
    const lines = createInterface({ input: fixture.stdout })[
      Symbol.asyncIterator
    ]();
    const { window, input, button } = JSON.parse((await lines.next()).value);
    const { owner, pid } = run({ action: "inspect", window });
    assert.equal(pid, fixture.pid);
    function act(action, [x, y], text) {
      const { geometry, image } = run({ action: "screenshot", window, owner });
      assert.ok(image.startsWith("iVBOR"));
      run({ action, window, owner, x, y, text, geometry });
    }
    act("type", input, "Türkçe");
    act("click", button);
    assert.equal((await lines.next()).value, "result:Türkçe");
    console.log(
      "Packaged helper captured, typed and clicked in the test window",
    );
  } finally {
    fixture.kill();
  }
};
