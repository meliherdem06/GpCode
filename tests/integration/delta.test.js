const test = require("node:test"),
  assert = require("node:assert/strict"),
  http = require("node:http"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  crypto = require("node:crypto"),
  zlib = require("node:zlib");
const {
  GenericDifferentialDownloader,
} = require("electron-updater/out/differentialDownloader/GenericDifferentialDownloader");
const { metadata } = require("../../platforms/macos/distribution.cjs"),
  { names } = require("../../apps/desktop/updates");
test("updater reconstructs the full ZIP using only changed HTTP ranges", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-delta-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const data = crypto.randomBytes(8 * 1024 * 1024);
  fs.writeFileSync(path.join(dir, "runtime"), data);
  function build(version) {
    const f = names("arm64", version),
      file = path.join(dir, f.zip);
    fs.writeFileSync(path.join(dir, "version"), version);
    require("node:child_process").execFileSync(
      process.platform === "win32" ? "7z" : "zip",
      process.platform === "win32"
        ? ["a", "-tzip", "-mx=0", file, "version", "runtime"]
        : ["-q", "-0", file, "version", "runtime"],
      { cwd: dir },
    );
    metadata(dir, "arm64", version);
    return {
      file,
      blocks: JSON.parse(
        zlib.gunzipSync(fs.readFileSync(path.join(dir, f.map))),
      ),
      info: JSON.parse(fs.readFileSync(path.join(dir, f.channel))).files[0],
    };
  }
  const old = build("1.0.0"),
    next = build("1.0.1");
  const full = fs.readFileSync(next.file);
  let transferred = 0;
  const server = http.createServer((req, res) => {
    const match = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || "");
    if (!match) {
      res.writeHead(416);
      res.end();
      return;
    }
    const start = Number(match[1]),
      end = Number(match[2]),
      chunk = full.subarray(start, end + 1);
    transferred += chunk.length;
    res.writeHead(206, {
      "content-range": "bytes " + start + "-" + end + "/" + full.length,
      "content-length": chunk.length,
    });
    res.end(chunk);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const newFile = path.join(dir, "rebuilt.zip");
  const downloader = new GenericDifferentialDownloader(
    next.info,
    {
      createRequest: http.request,
      addErrorAndTimeoutHandlers: (req, reject) => req.on("error", reject),
    },
    {
      oldFile: old.file,
      newFile,
      newUrl: new URL("http://127.0.0.1:" + server.address().port + "/gp.zip"),
      logger: { info() {}, warn() {}, error() {} },
      isUseMultipleRangeRequest: false,
    },
  );
  await downloader.download(old.blocks, next.blocks);
  assert(fs.readFileSync(newFile).equals(full));
  assert(transferred > 0 && transferred < full.length / 2);
  t.diagnostic(transferred + " / " + full.length + " bytes transferred");
});
