// On the disposable macOS runner this must boot a device without a click.
const { chromium } = require("playwright-core");
const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os");
const resources = path.resolve(process.argv[2]);
const { start, simulatorFrame, isAppleProject, recoverSimulator } = require(
  path.join(resources, "app/packages/workbench/workbench.js"),
);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "gp-panel-"));
const folder = path.join(temp, "Game");
fs.mkdirSync(path.join(folder, "Game.xcodeproj"), { recursive: true });
(async () => {
  const externalUIs = () => require("node:child_process")
    .execFileSync("ps", ["-axo", "pid=,comm="], {encoding:"utf8"})
    .split("\n")
    .filter(line => /\/(Simulator|Xcode|Device Hub|DeviceHub)\.app\/Contents\/MacOS\//.test(line));
  const existing = new Set(externalUIs());
  const engine = await start({
    resources,
    base: path.join(temp, "workbench"),
    folder,
  });
  let browser, page;
  try {
    browser = await chromium.launch(
      process.platform === "darwin"
        ? { channel: "chrome" }
        : { executablePath: "/usr/bin/chromium" },
    );
    page = await browser.newPage({
      viewport: { width: 1400, height: 850 },
      colorScheme: "dark",
    });
    const { name, value, url } = engine.cookie;
    await page
      .context()
      .addCookies([{ name, value, url, httpOnly: true, sameSite: "Strict" }]);
    await page.exposeFunction("checkProject", (cwd) => isAppleProject(cwd));
    await page.exposeFunction("simulatorFrame", simulatorFrame);
    await page.exposeFunction("recoverSimulator", async (id) => {
      console.log("Waiting for CoreSimulator after a failed connection");
      return recoverSimulator(id);
    });
    await page.addInitScript(() => {
      window.gpWorkspace = {
        isAppleProject: window.checkProject,
        simulatorFrame: window.simulatorFrame,
        recoverSimulator: window.recoverSimulator,
      };
    });
    await page.goto(engine.origin);
    await page
      .getByText("Device", { exact: true })
      .first()
      .waitFor({ timeout: 60000 });
    console.log("Device panel opened without clicks");
    if (process.platform === "darwin") {
      await page.waitForFunction(
        () =>
          Array.from(document.querySelectorAll("canvas,img")).some((el) => {
            const r = el.getBoundingClientRect();
            return (
              r.left > innerWidth / 2 &&
              r.width > 100 &&
              r.height > r.width &&
              (el.tagName === "IMG" ? el.naturalHeight : el.height) > 400
            );
          }),
        null,
        { timeout: 310000 },
      );
      const opened = externalUIs().filter(line => !existing.has(line));
      if (opened.length) throw Error("Unexpected external device UI: " + opened.join(", "));
      console.log(
        "Portrait device stream in right panel",
        (await page.locator("img[data-gp-frame]").count()) ? "simctl" : "video",
      );
    } else
      await page
        .getByText(/No simulators or emulators/)
        .first()
        .waitFor();
    await page.screenshot({
      timeout: 20000,
      path: path.join(
        process.env.RUNNER_TEMP || os.tmpdir(),
        "GpCode-panel.png",
      ),
    });
    await require("../../tests/integration/check-language.cjs")(page);
  } catch (error) {
    if (page)
      console.error((await page.locator("body").innerText()).slice(0, 1400));
    throw error;
  } finally {
    try {
      await browser?.close();
    } finally {
      engine.stop();
      // Device helpers may inherit the bootstrap pipe after the server exits.
      // This test never writes to it again and must not wait on those helpers.
      for (const pipe of engine.child.stdio.slice(3)) pipe?.destroy();
    }
  }
  console.log("Panel screenshot saved and browser closed");
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
