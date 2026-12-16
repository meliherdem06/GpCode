const test = require("node:test");
const assert = require("node:assert/strict");
const words = require("../../packages/workbench/i18n/tr.json");

test("Turkish uses intact project tokens and leaves unknown rich messages alone", async () => {
  const { localize } = await import(
    "../../packages/workbench/i18n/translate.mjs"
  );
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

test("Turkish confirmations retain titles and provider diagnostics retain literal paths", async () => {
  const { localize } = await import(
    "../../packages/workbench/i18n/translate.mjs"
  );
  const translations = require("../../packages/workbench/i18n/catalog.tr.json");
  const original = { "5e26a7ec14a66804": ['Delete thread "', ["title"], '"?'] };
  const tr = localize(original, words, translations);
  assert.deepEqual(tr["5e26a7ec14a66804"], [
    "“",
    ["title"],
    "” sohbeti silinsin mi?",
  ]);
  assert.equal(original["5e26a7ec14a66804"][0], 'Delete thread "');
  const { providerMessage } = await import(
    "../../packages/workbench/i18n/messages.mjs"
  );
  const diagnostic =
    'Codex CLI is not signed in. Sign in from Codex\'s provider settings, or run `codex login` with CODEX_HOME set to "/Users/ali/Projects".';
  assert.match(
    providerMessage(diagnostic, "tr-TR"),
    /oturumu açık değil.*Users\/ali\/Projects/,
  );
  assert.equal(providerMessage(diagnostic, "de"), diagnostic);
  assert.equal(providerMessage("Unknown", "tr"), "Unknown");
  assert.doesNotMatch(JSON.stringify(translations), /GP\d{2}|⁇|<unk>|\bT3\b|GpCode (?:Kodu|Code)\b/);
});

test("Turkish Edit and View menus keep native shortcuts", () => {
  const { editingMenus } = require("../../packages/workbench/native-menus");
  assert.equal(editingMenus(false)[0].role, "editMenu");
  assert.equal(
    editingMenus(true)[0].submenu.find((x) => x.role === "paste").label,
    "Yapıştır",
  );
  assert.equal(editingMenus(true)[1].label, "Görünüm");
});

test("sidebar only localizes blank thread placeholders", async () => {
  const { blankTitle } = await import(
    "../../packages/workbench/i18n/messages.mjs"
  );
  const thread = { title: "New thread" };
  assert.equal(blankTitle(thread, "tr"), "Yeni sohbet");
  assert.equal(blankTitle(thread, "fr"), "New thread");
  assert.equal(
    blankTitle({ ...thread, latestUserMessageAt: "2026-12-16" }, "tr"),
    "New thread",
  );
  assert.equal(
    blankTitle({ title: "New thread notes" }, "tr"),
    "New thread notes",
  );
});
