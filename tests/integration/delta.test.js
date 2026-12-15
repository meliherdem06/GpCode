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

test("GpCode patch checks ranges, handles repeated blocks and rejects damaged bytes", async (t) => {
  const { rebuild, digest } = require("../../apps/desktop/patch-zip");
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "gpcode-zip-"));
  t.after(() => fs.rmSync(cacheDir, { recursive: true, force: true }));
  const destination = path.join(cacheDir, "pending", "update.zip");
  fs.mkdirSync(path.dirname(destination));
  const map = (keys) =>
    zlib.gzipSync(
      JSON.stringify({
        version: "2",
        files: [
          {
            name: "file",
            offset: 0,
            checksums: keys,
            sizes: keys.map(() => 4),
          },
        ],
      }),
    );
  const old = Buffer.from("AAAABBBBCCCC");
  const next = Buffer.from("CCCCXXXXAAAAYYYYCCCC");
  fs.writeFileSync(path.join(cacheDir, "update.zip"), old);
  fs.writeFileSync(
    path.join(cacheDir, "current.blockmap"),
    map(["a", "b", "c"]),
  );
  const args = {
    cacheDir,
    destination,
    url: "https://example.test/v2.zip",
    info: {
      size: next.length,
      sha512: crypto.createHash("sha512").update(next).digest("base64"),
    },
    signal: new AbortController().signal,
  };
  const ranges = [];
  let mode = "normal";
  args.fetch = async (url, options) => {
    if (url.endsWith(".blockmap"))
      return new Response(map(["c", "x", "a", "y", "c"]));
    const range = options.headers.Range;
    ranges.push(range);
    const [start, end] = range.slice(6).split("-").map(Number);
    if (mode === "ignored") return new Response(next);
    const part =
      mode === "tamper"
        ? Buffer.alloc(end - start + 1)
        : next.subarray(start, end + 1);
    return new Response(part, {
      status: 206,
      headers: {
        "Content-Range": "bytes " + start + "-" + end + "/" + next.length,
      },
    });
  };
  const notifications = [];
  args.progress = (e) => notifications.push(e);
  const result = await rebuild(args);
  assert.deepEqual(result, { total: 8, transferred: 8, size: 20 });
  assert.deepEqual(ranges.sort(), ["bytes=12-15", "bytes=4-7"]);
  assert.equal(notifications.at(-1).percent, 100);
  assert.equal(await digest(destination), args.info.sha512);
  assert.deepEqual(fs.readFileSync(destination), next);
  mode = "ignored";
  await assert.rejects(rebuild(args), /Invalid range/);
  mode = "tamper";
  await assert.rejects(rebuild(args), /checksum mismatch/);
});

test("seed is rebuilt on version, archive or map changes and keeps the current cache only", async (t) => {
  const delta = require("../../apps/desktop/delta");
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-cache-"));
  t.after(() => fs.rmSync(cacheDir, { recursive: true, force: true }));
  const pending = path.join(cacheDir, "pending");
  fs.mkdirSync(pending);
  let version = "1.0.0",
    calls = 0;
  const app = {
    getVersion: () => version,
    getPath: () => "/Applications/GpCode.app/Contents/MacOS/GpCode",
  };
  const updater = {
    getOrCreateDownloadHelper: async () => ({
      cacheDir,
      cacheDirForPendingUpdate: pending,
    }),
  };
  const seed = () =>
    delta.seed(app, updater, async (_, args) => {
      calls++;
      fs.writeFileSync(args.at(-1), "local");
    });
  await seed();
  await seed();
  assert.equal(calls, 2);
  for (const file of ["current.blockmap", "update.zip"]) {
    fs.writeFileSync(path.join(cacheDir, file), "damaged");
    await seed();
  }
  assert.equal(calls, 6);
  version = "1.0.1";
  await seed();
  assert.equal(calls, 8);
  fs.writeFileSync(path.join(pending, "current.zip"), "local");
  await delta.cleanInstalled(app, updater, "current.zip");
  assert.equal(fs.existsSync(path.join(pending, "current.zip")), false);
  assert.equal(fs.existsSync(path.join(cacheDir, "update.zip")), true);
});

test("previous releases' cached installer is reused only with a matching published hash", async (t) => {
  const delta = require("../../apps/desktop/delta");
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "old-cache-"));
  t.after(() => fs.rmSync(cacheDir, { recursive: true, force: true }));
  const file = path.join(cacheDir, "update.zip");
  fs.writeFileSync(file, "signed-release");
  const calls = [];
  const app = {
    getVersion: () => "1.1.3",
    getPath: () => "/Applications/GpCode.app/Contents/MacOS/GpCode",
  };
  const updater = { getOrCreateDownloadHelper: async () => ({ cacheDir }) };
  const run = async (bin, args) => {
    calls.push(path.basename(bin));
    fs.writeFileSync(args.at(-1), "new");
  };
  const hash = crypto
    .createHash("sha512")
    .update("signed-release")
    .digest("base64");
  await delta.seed(app, updater, run, async () => hash);
  assert.deepEqual(calls, ["gp-blockmap"]);
  fs.writeFileSync(file, "wrong");
  await delta.seed(app, updater, run, async () => hash);
  assert.deepEqual(calls, ["gp-blockmap", "ditto", "gp-blockmap"]);
});
