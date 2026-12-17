const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const { chromium } = require(root + "/node_modules/playwright-core");
const { start } = require(root + "/packages/workbench/workbench");
// Compare placeholders, markup slots, and plural/select branches independently
// of word order. This runs against the actual packaged language modules.
function slots(value) {
  if (typeof value === "string") return "";
  if (Array.isArray(value)) {
    return value
      .filter((x) => typeof x !== "string")
      .map((x) =>
        Array.isArray(x)
          ? JSON.stringify([
              x[0],
              x[1],
              x[2] &&
                Object.fromEntries(
                  Object.entries(x[2]).map(([key, v]) => [key, slots(v)]),
                ),
            ])
          : slots(x),
      )
      .sort();
  }
  if (value && typeof value === "object")
    return JSON.stringify({ ...value, c: slots(value.c) });
}
async function checkCatalog() {
  const assets = path.resolve(process.argv[2], "client/assets");
  const read = async (name) =>
    (
      await import(
        require("node:url").pathToFileURL(path.join(assets, name)).href
      )
    ).default;
  const en = await read(
    fs.readdirSync(assets).find((name) => /^en-[\w-]+\.js$/.test(name)),
  );
  const tr = await read("gpcode-tr.js");
  assert.deepEqual(Object.keys(tr), Object.keys(en));
  for (const [key, value] of Object.entries(en))
    assert.deepEqual(slots(tr[key]), slots(value), key);
  console.log(Object.keys(en).length, "message structures verified");
}
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "gpcode-workspace-"));
(async () => {
  let engine, browser;
  try {
    await checkCatalog();
    const resources = path.join(temp, "resources");
    fs.mkdirSync(path.join(resources, "app/node_modules"), { recursive: true });
    fs.symlinkSync(
      path.resolve(process.argv[2]),
      path.join(resources, "workbench"),
    );
    fs.symlinkSync(
      path.join(root, "node_modules/agent-device"),
      path.join(resources, "app/node_modules/agent-device"),
    );
    fs.mkdirSync(path.join(resources, "app/device-hub"));
    fs.writeFileSync(path.join(resources, "app/device-hub/package.json"), "{}");
    engine = await start({
      resources,
      base: path.join(temp, "workbench"),
      folder: temp,
    });

    const profile = path.join(temp, "browser");
    async function launch(locale, preferred = []) {
      browser = await chromium.launchPersistentContext(profile, {
        executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
        args: ["--no-sandbox"],
        locale,
        viewport: { width: 1420, height: 875 },
        colorScheme: "dark",
      });
      await browser.addCookies([
        {
          name: engine.cookie.name,
          value: engine.cookie.value,
          url: engine.origin,
          httpOnly: true,
          sameSite: "Strict",
        },
      ]);
      await browser.addInitScript((languages) => {
        const installed = new Set();
        window.gpWorkspace = {
          plugins: async (provider, action, id) => {
            if (action === "install") installed.add(id);
            if (action === "remove") installed.delete(id);
            const key = provider + "-sample@demo";
            return {
              registered: true,
              items: [
                {
                  name: provider + "-sample",
                  id: key,
                  market: "demo",
                  description: "fixture",
                  installed: installed.has(key),
                  enabled: true,
                },
              ],
            };
          },
          captureArea: async () => true,
          getPreferredSystemLanguages: () => languages,
        };
      }, preferred);
      const page = browser.pages()[0];
      page.setDefaultTimeout(45000);
      page.on("pageerror", (error) => console.error(error.message));
      await page.goto(engine.origin + "/settings/browser");
      return page;
    }
    let page = await launch("en-US");
    const preview = () =>
      page.getByRole("switch", {
        name: "Auto-show floating preview",
        exact: true,
      });
    await preview().waitFor();
    assert.equal(
      await page
        .getByText("Only available in the desktop app.", { exact: true })
        .count(),
      0,
    );
    await preview().click();
    await page.waitForFunction(
      () =>
        document
          .querySelector('[aria-label="Auto-show floating preview"]')
          ?.getAttribute("aria-checked") === "true",
    );
    await page.goto(engine.origin + "/settings/snap-shot");
    await page.getByRole("checkbox", { name: /Enable shortcut/ }).check();
    await browser.close();
    page = await launch("en-US");
    await preview().waitFor();
    assert.equal(await preview().getAttribute("aria-checked"), "true");
    await page.goto(engine.origin + "/settings/snap-shot");
    assert.ok(
      await page.getByRole("checkbox", { name: /Enable shortcut/ }).isChecked(),
    );
    console.log("Browser and snapshot settings survived restart");
    await browser.close();
    page = await launch("en-US", ["tr-TR", "en-US"]);
    await page.goto(engine.origin + "/settings/general");
    await page.locator('[aria-label="Dil"]').first().click();
    await page.getByRole("option", { name: "English", exact: true }).click();
    await page.locator('[aria-label="Language"]').first().waitFor();
    await browser.close();
    page = await launch("en-US", ["tr-TR", "en-US"]);
    await page.goto(engine.origin + "/settings/general");
    await page.locator('[aria-label="Language"]').first().click();
    await page
      .getByRole("option", { name: "System default", exact: true })
      .click();
    await page.locator('[aria-label="Dil"]').first().waitFor();
    assert.equal(await page.locator('[data-settings-section="/settings/labs"]').count(),0);
    assert.equal(await page.locator('[data-settings-section="/settings/secrets"]').count(),0);
    assert.equal(await page.getByText("Gezinme bağlantıları",{exact:true}).count(),0);
    await page.goto(engine.origin+"/settings/labs");
    await page.locator('[aria-label="Dil"]').first().waitFor();
    assert.equal(await page.getByText("Deneysel özellikler",{exact:true}).count(),0);
    await page.goto(engine.origin + "/");
    const nav = page.locator(".gp-navigation");
    await nav.getByText("Yeni sohbet", { exact: true }).waitFor();
    await nav.getByText("Görev merkezi",{exact:true}).click();
    const studio=page.locator("dialog.gp-studio[open]");
    await studio.waitFor({timeout:8000});
    for(const name of ["Sohbet sekmeleri","Canlı önizleme","Bakım ve geçmiş","Hesaplar","Proje hafızası","Karşılaştır","Ajan ekibi","Sohbet taşı","Hata düzelt","Proje haritası","Geri al","Görev merkezi"]){
      await studio.locator("nav").getByText(name,{exact:true}).click({timeout:3000});
      await studio.locator("h2").filter({hasText:name}).waitFor({timeout:3000});
    }
    await studio.locator("nav").getByText("Proje hafızası").click();
    await studio.locator("textarea").fill("GpCode 2.0 fixture");
    await studio.getByRole("checkbox",{name:"Bu projede hafızayı kullan"}).check();
    await studio.getByText("Kaydet",{exact:true}).click();
    await studio.getByText("Kaydedildi",{exact:true}).waitFor();
    await page.keyboard.press("Escape");
    await nav.getByText("Görev merkezi",{exact:true}).click();
    assert.equal(await studio.locator("textarea").inputValue(),"GpCode 2.0 fixture");
    await page.keyboard.press("Escape");
    console.log("Twelve task center tabs and project memory passed");
    await nav.locator(".gp-brand").click();
    await nav.getByText("Proje ekle", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await nav.locator(".gp-search-toggle").click();
    await nav.locator("input:focus").waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await nav.getByText("Daha fazla", {exact:true}).count(),0);
    await nav.locator(".gp-brand").click();
    await nav.locator('a[href="/usage"]').waitFor();
    await page.keyboard.press("Escape");
    console.log(
      "System language, explicit override, restart and sidebar passed",
    );
    await nav.getByText("Eklentiler", { exact: true }).click();
    const panel = page.locator(".gp-plugins");
    for (const [tab, plugin] of [
      ["Codex", "codex-sample"],
      ["Claude Code", "claude-sample"],
    ]) {
      await panel.getByRole("button", { name: tab, exact: true }).click();
      await panel.locator("input").fill(plugin);
      await panel.getByText(plugin, { exact: true }).waitFor();
      await panel.getByText("Kur", { exact: true }).click();
      await panel.getByText("Kaldır", { exact: true }).click();
      await panel.getByText("Kur", { exact: true }).waitFor();
    }
    await panel.getByRole("button", { name: "MCP sunucuları" }).click();
    await page.getByText("Sunucu ekle", { exact: true }).first().click();
    await page.getByText("Bir MCP sunucusu ekle", { exact: true }).waitFor();
    await page.goto(engine.origin + "/");
    console.log("Plugin controls and MCP form passed");
    const usage = page.locator(
      '[data-sidebar=footer] button[aria-label="Kullanım"]',
    );
    await usage.click();
    const popup = page.locator(".gp-limits:popover-open");
    await popup.waitFor();
    const bounds = await popup.boundingBox();
    assert.ok(bounds.width <= 280 && bounds.height <= 270);
    await popup.locator("button.gp-limit-link").waitFor();
    await page.waitForFunction(
      () => document.querySelector(".gp-limits")?.innerText.length > 55,
    );
    assert.doesNotMatch(
      await popup.innerText(),
      /CLI is not signed in|Could not load limits|Limitler yüklenemedi/,
    );
    await page
      .locator("[data-app-sidebar] [data-project-folder]")
      .first()
      .waitFor();
    await page.keyboard.press("Escape");
    await popup.waitFor({ state: "hidden" });
    await usage.click();
    await popup.locator("button.gp-limit-link").click();
    await page.waitForURL("**/usage");
    await page.getByText("Sınırlar", { exact: true }).first().waitFor();
    console.log("Turkish limits popup and full usage page passed");
    await page.goto(engine.origin + "/");
    const row = page.locator("[data-thread-item] [data-sidebar-row]").first();
    await row.click({ button: "right" });
    await page.getByText("Sabitle", { exact: true }).first().click();
    const pinned = page
      .locator('[data-sidebar-section="pinned"] [data-sidebar-row]')
      .first();
    await pinned.waitFor();
    assert.ok((await pinned.boundingBox()).height <= 32);
    await pinned.hover();
    await pinned.getByRole("button", { name: "Sabitlemeyi kaldır" }).click();
    await pinned.waitFor({ state: "hidden" });
    console.log("Compact pin and unpin passed");
    await require("./check-team.cjs")(page,engine.origin);
  } finally {
    if (browser) await browser.close();
    engine?.stop();
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5 });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
