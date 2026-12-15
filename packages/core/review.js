const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { diffLines, createTwoFilesPatch } = require("diff");
function source(cwd, name) {
  const root = fs.realpathSync(cwd),
    file = path.resolve(root, name);
  const relative = path.relative(root, file);
  if (
    relative.startsWith("..") ||
    path.isAbsolute(relative) ||
    relative.split(path.sep).includes(".git") ||
    fs.realpathSync(file) !== file
  )
    throw Error("Proje dışı veya korunan dosya");
  const st = fs.statSync(file);
  if (!st.isFile() || st.size > 512000 || st.nlink !== 1)
    throw Error("Yalnızca 512 KB altındaki normal dosyalar");
  const text = new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: true,
  }).decode(fs.readFileSync(file));
  if (text.includes("\0")) throw Error("İkili dosya");
  return { root, file, relative, text };
}
function save(cwd, name, base, text) {
  const current = source(cwd, name);
  if (current.text !== base) throw Error("Dosya değişti. Yeniden açın.");
  if (typeof text !== "string" || Buffer.byteLength(text) > 512000)
    throw Error("Dosya çok büyük");
  fs.writeFileSync(current.file, text);
}
function review(cwd, name, operation = "read", selected = [], version) {
  const { root, file, relative, text } = source(cwd, name);
  const git = (args, opts = {}) =>
    execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      timeout: 5000,
      maxBuffer: 4 * 1024 * 1024,
      ...opts,
    });
  const prefix = git(["rev-parse", "--show-prefix"]).trimEnd();
  const key = prefix + relative.split(path.sep).join("/");
  if (/[\r\n\t"\\]/.test(key)) throw Error("Dosya adı desteklenmiyor");
  const stage = git([
    "--literal-pathspecs",
    "ls-files",
    "--stage",
    "--",
    relative,
  ]);
  if (!/^100(644|755) [a-f0-9]+ 0\t/.test(stage))
    throw Error("Satır seçimi için Git takibindeki bir metin dosyasını açın.");
  const base = git(["show", ":" + key]);
  if (base.includes("\0") || base.includes("\uFFFD"))
    throw Error("UTF-8 metin dosyası gerekli");
  const hash = crypto
    .createHash("sha256")
    .update(base + "\0" + text)
    .digest("hex");
  const parts = diffLines(base, text, { timeout: 800 });
  if (!parts) throw Error("Fark çok büyük");
  let n = 0;
  const lines = parts.flatMap(
    (part) =>
      part.value.match(/[^\n]*\n|[^\n]+$/g)?.map((value) => ({
        value,
        sign: part.added ? "+" : part.removed ? "-" : " ",
        id: n++,
      })) || [],
  );
  if (operation === "read") return { version: hash, lines };
  if (version !== hash || !selected.length)
    throw Error("Satırları yeniden seçin");
  const ids = new Set(selected);
  const stageOnly = operation === "stage";
  const result = lines
    .filter(
      (l) =>
        l.sign === " " ||
        (ids.has(l.id) === stageOnly ? l.sign === "+" : l.sign === "-"),
    )
    .map((l) => l.value)
    .join("");
  if (stageOnly) {
    const patch = createTwoFilesPatch("a/" + key, "b/" + key, base, result);
    git(
      [
        "-C",
        git(["rev-parse", "--show-toplevel"]).trimEnd(),
        "apply",
        "--cached",
        "--whitespace=nowarn",
        "-",
      ],
      { input: patch },
    );
  } else if (operation === "undo") save(root, relative, text, result);
  return { text: stageOnly ? text : result };
}
module.exports = { source, save, review };
