const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { installTurkish } = require("../../packages/workbench/i18n/install.cjs");

test("workbench loads Turkish offline via the same locale registry as English", async (t) => {
  const assets = fs.mkdtempSync(path.join(os.tmpdir(), "gpcode-tr-"));
  t.after(() => fs.rmSync(assets, { recursive: true, force: true }));
  const entry = path.join(assets, "diffRendering-test.js");
  fs.writeFileSync(path.join(assets, "package.json"), '{"type":"module"}');
  fs.writeFileSync(
    path.join(assets, "en-test.js"),
    'export default {a:"Language",b:"New thread",c:"Device"}',
  );
  fs.writeFileSync(
    entry,
    [
      "export const names={en:`English`,zh:`中文（简体）`};",
      "export const config={locales:[`de`,`es`,`fr`,`ja`,`ko`,`zh`],src:[`src/**/*.{ts,tsx}`]};",
      'export const loaders={"./translations/zh.json":()=>null};',
    ].join("\n"),
  );
  installTurkish(assets);
  const { names, config, loaders } = await import(pathToFileURL(entry).href);
  assert.equal(names.tr, "Türkçe");
  assert.equal(names.en, "English");
  assert.deepEqual(config.locales, ["tr", "de", "es", "fr", "ja", "ko", "zh"]);
  const tr = await loaders["./translations/tr.json"]();
  assert.deepEqual(tr.default, { a: "Dil", b: "Yeni sohbet", c: "Cihaz" });
  assert.throws(() => installTurkish(assets), /Unexpected locale/);
});
