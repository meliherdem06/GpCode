// Seed the first differential update from the installed, signed app. Chunk the
// local copy itself: Finder and ditto can change timestamps and archive order.
const fs = require("node:fs/promises"),
  path = require("node:path");
const exec = require("node:util").promisify(
  require("node:child_process").execFile,
);
async function seed(app, updater, run = exec) {
  const { cacheDir } = await updater.getOrCreateDownloadHelper();
  await fs.mkdir(cacheDir, { recursive: true, mode: 0o700 });
  const zip = path.join(cacheDir, "update.zip"),
    map = path.join(cacheDir, "current.blockmap");
  try {
    await fs.access(zip);
    await fs.access(map);
    return;
  } catch {}
  const tmp = await fs.mkdtemp(path.join(cacheDir, "seed-"));
  try {
    const archive = path.join(tmp, "update.zip"),
      blocks = path.join(tmp, "current.blockmap");
    const bundle = path.posix.resolve(app.getPath("exe"), "../../..");
    await run("/usr/bin/ditto", ["-c", "-k", "--keepParent", bundle, archive], {
      timeout: 300000,
    });
    await run(
      path.posix.join(bundle, "Contents/Resources/gp-blockmap"),
      ["blockmap", "-i", archive, "-o", blocks],
      { timeout: 120000 },
    );
    await fs.rename(archive, zip);
    await fs.rename(blocks, map);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}
module.exports = { seed };
