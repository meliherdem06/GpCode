const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const { chromium } = require(root + "/node_modules/playwright-core");
const { start } = require(root + "/packages/workbench/workbench");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "gpcode-about-"));
(async () => {
  let engine, browser;
  try {
    const resources = path.join(temp, "resources");
    fs.mkdirSync(path.join(resources, "app/node_modules"), { recursive: true });
    fs.symlinkSync(path.resolve(process.argv[2]), path.join(resources, "workbench"));
    fs.symlinkSync(path.join(root, "node_modules/agent-device"), path.join(resources, "app/node_modules/agent-device"));
    fs.mkdirSync(path.join(resources, "app/device-hub"));
    fs.writeFileSync(path.join(resources, "app/device-hub/package.json"), "{}");
    engine = await start({ resources, base: path.join(temp, "workbench"), folder: temp });

    const profile=path.join(temp,"browser");
    async function launch(locale){
      browser=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROMIUM || "/usr/bin/chromium",args:["--no-sandbox"],locale,viewport:{width:1420,height:875},colorScheme:'dark'});
      await browser.addCookies([{name:engine.cookie.name,value:engine.cookie.value,url:engine.origin,httpOnly:true,sameSite:'Strict'}]);
      await browser.addInitScript(()=>{ window.gpWorkspace = {captureArea:async()=>true}; });
      const page=browser.pages()[0];
      page.setDefaultTimeout(45000);
      page.on("pageerror", error => console.error(error.message));
      await page.goto(engine.origin+"/settings/browser");
      return page;
    }
    let page = await launch("en-US");
    const preview = () => page.getByRole("switch",{name:"Auto-show floating preview",exact:true});
    await preview().waitFor();
    assert.equal(await page.getByText("Only available in the desktop app.",{exact:true}).count(),0);
    await preview().click();
    await page.waitForFunction(()=>document.querySelector('[aria-label="Auto-show floating preview"]')?.getAttribute("aria-checked")==="true");
    await page.goto(engine.origin+"/settings/snap-shot");
    await page.getByRole("checkbox",{name:/Enable shortcut/}).check();
    await browser.close();
    page = await launch("en-US");
    await preview().waitFor();
    assert.equal(await preview().getAttribute("aria-checked"),"true");
    await page.goto(engine.origin+"/settings/snap-shot");
    assert.ok(await page.getByRole("checkbox",{name:/Enable shortcut/}).isChecked());
    console.log("Browser and snapshot settings survived restart");
    await page.goto(engine.origin+"/settings/general");
    await page.locator('[aria-label="Language"]').first().click();
    await page.getByRole("option",{name:"Türkçe",exact:true}).click();
    await page.locator('[aria-label="Dil"]').first().waitFor();
    await page.goto(engine.origin+"/");
    const usage=page.locator('[data-sidebar=footer] button[aria-label="Kullanım"]');
    await usage.click();
    const popup=page.locator(".gp-limits:popover-open");
    await popup.waitFor();
    await popup.locator("button.gp-limit-link").waitFor();
    await page.waitForFunction(()=>document.querySelector(".gp-limits")?.innerText.length>55);
    console.log(await popup.innerText());
    await page.keyboard.press("Escape");
    await popup.waitFor({state:"hidden"});
    await usage.click();
    await popup.locator("button.gp-limit-link").click();
    await page.waitForURL("**/usage");
    await page.getByText("Sınırlar",{exact:true}).first().waitFor();
    console.log("Turkish limits popup and full usage page passed");
  } finally {
    if (browser) await browser.close();
    engine?.stop();
    fs.rmSync(temp, { recursive: true, force: true });
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
