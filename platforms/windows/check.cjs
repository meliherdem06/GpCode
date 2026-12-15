const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os"),
  assert = require("node:assert/strict"),
  { execFileSync } = require("node:child_process");
const resources = path.resolve("dist/windows/win-unpacked/resources");
const { start } = require(
  path.join(resources, "app/packages/workbench/workbench.js"),
);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "GpCode check "));
(async () => {
  const node = path.join(resources, "runtime/bin/node.exe");
  for (const file of [
    "runtime/bin/node.exe",
    "tools/codex/bin/codex.exe",
    "tools/git/cmd/git.exe",
    "tools/codex/codex-path/rg.exe",
  ])
    execFileSync(path.join(resources, file), ["--version"], {
      stdio: "inherit",
    });
  for (const file of [
    "app/device-hub/dist/server/cli.mjs",
    "app/node_modules/agent-device/bin/agent-device.mjs",
  ])
    execFileSync(node, [path.join(resources, file), "--help"]);
  for (const file of [
    "app/node_modules/node-pty/prebuilds/win32-x64/conpty.node",
    "tools/GpComputerUse.exe",
    "workbench/client/assets/gpcode-about-info.js",
  ])
    assert(fs.existsSync(path.join(resources, file)), file);
  const refused = JSON.parse(
    execFileSync(path.join(resources, "tools/GpComputerUse.exe"), [], {
      encoding: "utf8",
      input: JSON.stringify({ action: "inspect", window: 0 }),
    }),
  );
  assert.ok(refused.error, "Invalid desktop window must be refused");
  const folder = path.join(temp, "Sample");
  fs.mkdirSync(folder);
  fs.writeFileSync(path.join(folder, "AndroidManifest.xml"), "<manifest/>");
  const engine = await start({
    resources,
    base: path.join(temp, "home"),
    folder,
  });
  try {
    const headers = { cookie: engine.cookie.name + "=" + engine.cookie.value };
    const session = await fetch(engine.origin + "/api/auth/session", {
      headers,
    }).then((r) => r.json());
    assert.equal(session.authenticated, true);
    assert.match(
      await fetch(engine.origin, { headers }).then((r) => r.text()),
      /<title>GpCode/,
    );
    console.log("Authenticated Windows workspace and native tools verified");
    const { chromium } = require("playwright-core");
    const browser = await chromium.launch({ channel: "chrome" });
    try {
      const page = await browser.newPage({
        viewport: { width: 1400, height: 850 },
      });
      const { name, value, url } = engine.cookie;
      await page
        .context()
        .addCookies([{ name, value, url, httpOnly: true, sameSite: "Strict" }]);
      const { isAndroidProject } = require(
        path.join(resources, "app/packages/workbench/devices.js"),
      );
      await page.exposeFunction("checkProject", (cwd) => isAndroidProject(cwd));
      await page.addInitScript(() => {
        window.gpWorkspace = { isAndroidProject: window.checkProject };
      });
      await page.goto(engine.origin);
      await page
        .getByText("Device", { exact: true })
        .first()
        .waitFor({ timeout: 90000 });
      console.log(
        "Windows Android project opened the Device panel without a click",
      );
      await require("../../tests/integration/check-language.cjs")(page);
    } finally {
      await browser.close();
    }
  } finally {
    engine.stop();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
