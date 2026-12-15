// The cache is a source of bytes only. Never install from it without checking
// the new ZIP's published SHA-512 and passing native signature validation.
const fs = require("node:fs/promises");
const path = require("node:path");
const { digest, rebuild } = require("./patch-zip");
const exec = require("node:util").promisify(
  require("node:child_process").execFile,
);
const names = (dir) => ({
  zip: path.join(dir, "update.zip"),
  map: path.join(dir, "current.blockmap"),
  stamp: path.join(dir, "gpcode-baseline.json"),
});

async function remember(dir, version, expected) {
  const { zip, map, stamp } = names(dir);
  const sha512 = await digest(zip);
  if (expected && expected !== sha512)
    throw Error("Cached ZIP sha512 mismatch");
  await fs.writeFile(
    stamp,
    JSON.stringify({ version, sha512, blocks: await digest(map) }),
    { mode: 0o600 },
  );
}

async function seed(app, updater, run = exec, publishedHash) {
  const { cacheDir } = await updater.getOrCreateDownloadHelper();
  await fs.mkdir(cacheDir, { recursive: true, mode: 0o700 });
  const { zip, map, stamp } = names(cacheDir);
  const version = app.getVersion();
  let reuseArchive = false;
  try {
    const saved = JSON.parse(await fs.readFile(stamp, "utf8"));
    if (
      saved.version === version &&
      saved.blocks === (await digest(map)) &&
      saved.sha512 === (await digest(zip))
    )
      return;
  } catch {}
  // An older GpCode release may have cached an official ZIP without our
  // stamp. Trust it only after matching the pinned version's published hash.
  if (publishedHash) {
    try {
      await fs.access(zip);
      const expected = await publishedHash();
      reuseArchive = Boolean(expected) && expected === (await digest(zip));
    } catch {} // Rebuild from the signed local installation if unavailable.
  }
  // A first install from DMG has no ZIP. Finder can change timestamps, so
  // build a map of the actual local bytes instead of assuming release offsets.
  const tmp = await fs.mkdtemp(path.join(cacheDir, "seed-"));
  try {
    const { zip: archive, map: blocks } = names(tmp);
    const bundle = path.posix.resolve(app.getPath("exe"), "../../..");
    if (!reuseArchive)
      await run(
        "/usr/bin/ditto",
        ["-c", "-k", "--keepParent", bundle, archive],
        { timeout: 300000 },
      );
    await run(
      path.posix.join(bundle, "Contents/Resources/gp-blockmap"),
      ["blockmap", "-i", reuseArchive ? zip : archive, "-o", blocks],
      { timeout: 120000 },
    );
    if (!reuseArchive) await fs.rename(archive, zip);
    await fs.rename(blocks, map);
    await remember(cacheDir, version);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

// MacUpdater normally falls back to a full download silently. Keep its cache,
// authenticated Squirrel handoff and signature checks, but propagate errors.
function createUpdater(
  net,
  Base = require("electron-updater").MacUpdater,
  ...args
) {
  return new (class extends Base {
    async differentialDownloadInstaller(file, options, destination) {
      const controller = new AbortController();
      const cancel = () => controller.abort();
      const token = options.cancellationToken;
      token.once("cancel", cancel);
      try {
        if (token.cancelled) cancel();
        await rebuild({
          cacheDir: this.downloadedUpdateHelper.cacheDir,
          destination,
          url: file.url.href,
          info: file.info,
          fetch: (url, opts) => net.fetch(url, opts),
          progress: (event) =>
            this.emit("download-progress", { ...event, deltaOnly: true }),
          signal: controller.signal,
        });
        return false;
      } finally {
        token.removeListener("cancel", cancel);
      }
    }
  })(...args);
}

// Drop only the redundant pending copy after the new app has launched.
async function cleanInstalled(app, updater, zipName) {
  const { cacheDir, cacheDirForPendingUpdate: pending } =
    await updater.getOrCreateDownloadHelper();
  const { zip, stamp } = names(cacheDir);
  try {
    const saved = JSON.parse(await fs.readFile(stamp, "utf8"));
    if (saved.version !== app.getVersion()) return;
    const copy = path.join(pending, zipName);
    if (
      (await fs.stat(copy)).size === (await fs.stat(zip)).size &&
      saved.sha512 === (await digest(zip))
    )
      await fs.unlink(copy);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

module.exports = { seed, remember, createUpdater, cleanInstalled };
