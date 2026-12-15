const test = require("node:test");
const assert = require("node:assert/strict");
const words = require("../../packages/workbench/i18n/tr.json");

test("Turkish uses intact project tokens and leaves unknown rich messages alone", async () => {
  const { localize } =
    await import("../../packages/workbench/i18n/translate.mjs");
  const token = ["project"];
  const rich = [{ t: "span", c: "Settings", i: 1 }];
  const catalog = {
    plain: "Settings",
    prompt: ["What should we build in ", token, "?"],
    rich,
    fallback: "Untranslated",
    inherited: "constructor",
  };
  const result = localize(catalog, words);
  assert.equal(result.plain, "Ayarlar");
  assert.deepEqual(result.prompt, [token, " projesinde ne geliştirelim?"]);
  assert.equal(result.rich, rich);
  assert.equal(result.inherited, "constructor");
  assert.equal(result.fallback, catalog.fallback);
  assert.equal(catalog.plain, "Settings");
});
