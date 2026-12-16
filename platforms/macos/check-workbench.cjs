const path = require("node:path"),
  os = require("node:os"),
  fs = require("node:fs"),
  assert = require("node:assert/strict"),
  { execFileSync } = require("node:child_process");
const resources = path.resolve(process.argv[2]);
const { start } = require(path.join(resources, "app/packages/workbench/workbench.js"));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "gp engine-"));
(async () => {
  assert.equal(typeof require(path.join(resources, "../Helpers/GpScreenAccess.node")), "function");
  await require("./check-window.cjs")(resources, temp);
  const map = path.join(temp, "test.blockmap");
  execFileSync(path.join(resources, "gp-blockmap"), [
    "blockmap",
    "-i",
    path.join(resources, "app-update.yml"),
    "-o",
    map,
  ]);
  assert(fs.statSync(map).size > 0);
  assert.equal(
    typeof require(path.join(resources, "app/node_modules/electron-updater"))
      .MacUpdater,
    "function",
  );
  const node = path.join(resources, "runtime/bin/node");
  assert(fs.statSync(node).size < 1024, "Unexpected standalone Node executable");
  execFileSync(node, [
    "-e",
    "if (!process.versions.electron) throw Error('Expected embedded Node'); require(process.argv[1]); require(process.argv[2]);",
    path.join(resources, "app/apps/desktop/patch-zip.js"),
    path.join(resources, "workbench/node_modules/onnxruntime-node/bin/napi-v6/darwin/arm64/onnxruntime_binding.node"),
  ]);
  assert.match(
    execFileSync(
      node,
      [
        path.join(
          resources,
          "app/node_modules/agent-device/bin/agent-device.mjs",
        ),
        "--version",
      ],
      { encoding: "utf8" },
    ),
    /0\.22\.0/,
  );
  execFileSync(node, [
    path.join(resources, "app/device-hub/dist/server/cli.mjs"),
    "--help",
  ]);
  const engine = await start({
    resources,
    base: path.join(temp, "workbench"),
    folder: temp,
  });
  try {
    const headers = { cookie: engine.cookie.name + "=" + engine.cookie.value };
    const status = await fetch(engine.origin + "/api/auth/session", {
      headers,
    }).then((r) => r.json());
    assert.equal(status.authenticated, true);
    const html = await fetch(engine.origin, { headers }).then((r) => r.text());
    assert.match(html, /<title>GpCode/);
    assert.match(html, /browserAutoShowFloatingPreview/);
    console.log(
      "Signed server, desktop bootstrap, client, device hub and agent-device verified",
    );
  } finally {
    engine.stop();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
