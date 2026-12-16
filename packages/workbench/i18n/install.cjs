const fs = require("node:fs");
const path = require("node:path");

// Extend the bundled GT loader, using the same preference and system-locale
// resolution as all built-in languages. Fail the build on upstream drift.
function installTurkish(assets) {
  const files = fs.readdirSync(assets);
  const entry = files.find((f) => /^diffRendering-[\w-]+\.js$/.test(f));
  const english = files.find((f) => /^en-[\w-]+\.js$/.test(f));
  if (!entry || !english) throw Error("Missing workbench locale assets");
  const file = path.join(assets, entry);
  let code = fs.readFileSync(file, "utf8");
  for (const [marker, prefix] of [
    ["zh:`中文（简体）`", "tr:`Türkçe`,"],
    // The settings menu scrolls. Keep Turkish immediately after English.
    ["`de`,`es`,`fr`,`ja`,`ko`", "`tr`,"],
    [
      '"./translations/zh.json":',
      '"./translations/tr.json":()=>import("./gpcode-tr.js"),',
    ],
  ]) {
    if (code.split(marker).length !== 2 || code.includes(prefix + marker))
      throw Error("Unexpected locale manifest: " + marker);
    code = code.replace(marker, prefix + marker);
  }
  const translate = fs.readFileSync(
    path.join(__dirname, "translate.mjs"),
    "utf8",
  );
  fs.writeFileSync(
    path.join(assets, "gpcode-tr.js"),
    'import en from "./' +
      english +
      '";\n' +
      translate +
      "\nexport default localize(en, " +
      JSON.stringify(require("./tr.json")) + ", " +
      JSON.stringify(require("./catalog.tr.json")) +
      ");\n",
  );
  fs.writeFileSync(file, code);
}

module.exports = { installTurkish };
