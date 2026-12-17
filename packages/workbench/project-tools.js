const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

async function audit(root) {
  const large = [],
    caches = [],
    sources = [];
  let count = 0,
    bytes = 0,
    partial = false,
    packages = [];
  async function walk(dir) {
    for (const f of await fs.readdir(dir, { withFileTypes: true })) {
      if (++count > 6000) {
        partial = true;
        return;
      }
      if (f.isSymbolicLink() || f.name === ".git") continue;
      const file = path.join(dir, f.name),
        name = path.relative(root, file);
      if (f.isDirectory()) {
        if (
          [
            "node_modules",
            "dist",
            "build",
            ".cache",
            "coverage",
            ".next",
            "target",
            ".turbo",
            ".venv",
          ].includes(f.name)
        ) {
          caches.push(name);
          continue;
        }
        await walk(file);
      } else if (f.isFile()) {
        const { size } = await fs.lstat(file);
        if (size > 5 * 1024 * 1024) large.push({ name, size });
        if (size > 512000 || bytes > 12000000) {
          partial = true;
          continue;
        }
        if (name === "package.json") {
          try {
            packages = Object.keys(
              JSON.parse(await fs.readFile(file, "utf8")).dependencies || {},
            );
          } catch {
            partial = true;
          }
        } else if (/\.[cm]?[jt]sx?$/.test(name)) {
          bytes += size;
          sources.push(await fs.readFile(file, "utf8"));
        }
      }
    }
  }
  await walk(root);
  const source = sources.join("\n");
  return {
    partial,
    large: large.sort((a, b) => b.size - a.size).slice(0, 20),
    caches: caches.slice(0, 30),
    unused: packages
      .slice(0, 500)
      .filter((k) => !source.includes(k))
      .slice(0, 40),
  };
}

async function tools({
  action,
  folder,
  sha,
  run,
  confirm,
  store,
  valid,
  head,
  clean,
}) {
  if (typeof folder !== "string" || !path.isAbsolute(folder))
    throw Error("project");
  const root = await fs.realpath(folder);
  if (root === path.parse(root).root) throw Error("project");
  if (!(await confirm(action, root, sha ? [sha] : []))) return null;
  if (action === "audit") return audit(root);
  if (action === "cleanup" || action === "candidates") {
    const trees = [];
    for (const id of await fs.readdir(store).catch(() => [])) {
      if (!valid(id)) continue;
      const dir = path.join(store, id);
      try {
        const job = JSON.parse(
          await fs.readFile(path.join(dir, "job.json"), "utf8"),
        );
        if (!job.applied || job.root !== root) continue;
        for (const [step, state] of Object.entries(job.steps)) {
          if (!valid(step) || !state.done) continue;
          const tree = path.join(dir, step);
          try {
            if (
              (await fs.realpath(tree)) !== tree ||
              (await head(tree)) !== state.base ||
              (await run(tree, [
                "status",
                "--porcelain",
                "--ignored",
                "--untracked-files=all",
              ]))
            )
              continue;
            if (
              (await fs.realpath(
                await run(tree, ["rev-parse", "--show-toplevel"]),
              )) !== tree
            )
              continue;
            trees.push(tree);
          } catch {}
        }
      } catch {}
    }
    if (action === "cleanup" && trees.length) {
      if (!(await confirm("remove", root, trees))) return null;
      const removed = [];
      for (const tree of trees) {
        if (
          await run(tree, [
            "status",
            "--porcelain",
            "--ignored",
            "--untracked-files=all",
          ])
        )
          continue;
        await run(root, ["worktree", "remove", tree]);
        removed.push(tree);
      }
      return { removed };
    }
    return { trees };
  }
  const log = await run(root, [
    "log",
    "-60",
    "--format=%H%x09%cs%x09%s",
    "--",
    ".",
  ]);
  const commits = log
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [hash, date, ...subject] = line.split("\t");
      return { hash, date, title: subject.join(" ") };
    });
  if (action === "history") return { commits };
  if (!commits.some((c) => c.hash === sha)) throw Error("project");
  const current = await head(root);
  const args = ["diff", "--no-ext-diff", "--no-textconv", "--no-renames"];
  const files = (
    await run(root, [...args, "--name-status", current, sha, "--", "."])
  )
    .split("\n")
    .filter(Boolean);
  if (action === "changes" || !files.length) return { files };
  if (!(await clean(root))) throw Error("dirty");
  if (!(await confirm("restoreFiles", root, [sha, ...files]))) return null;
  if ((await head(root)) !== current || !(await clean(root)))
    throw Error("changed");
  const repo = await run(root, ["rev-parse", "--show-toplevel"]);
  await fs.mkdir(store, { recursive: true, mode: 0o700 });
  const patch = path.join(store, randomUUID() + ".patch");
  try {
    await run(root, [
      ...args,
      "--binary",
      "--output=" + patch,
      current,
      sha,
      "--",
      ".",
    ]);
    await run(repo, ["apply", "--check", patch]);
    await run(repo, ["apply", patch]);
    return { restored: files };
  } finally {
    await fs.unlink(patch).catch(() => {});
  }
}
module.exports = { tools };
