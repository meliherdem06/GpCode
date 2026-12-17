const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const exec = require("node:util").promisify(
  require("node:child_process").execFile,
);
const valid = (id) => typeof id === "string" && /^[a-f0-9-]{36}$/.test(id);
function teamGit({ base, git = "git", confirm }) {
  const store = path.join(base, "teams");
  const locks = new Set();
  const env = { ...process.env, GIT_TERMINAL_PROMPT: "0" };
  for (const k of [
    "GIT_INDEX_FILE",
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_COMMON_DIR",
  ])
    delete env[k];
  async function run(cwd, args, extra = {}) {
    const r = await exec(
      git,
      [
        "-c",
        "core.fsmonitor=false",
        "-c",
        "core.hooksPath=" + path.join(store, "no-hooks"),
        ...args,
      ],
      {
        cwd,
        env: { ...env, ...extra },
        timeout: 90000,
        windowsHide: true,
        maxBuffer: 8 * 1024 * 1024,
      },
    );
    return r.stdout.replace(/\r?\n$/, "");
  }
  const head = (root) => run(root, ["rev-parse", "--verify", "HEAD"]);
  const clean = async (root) =>
    !(await run(root, ["status", "--porcelain=v1", "--untracked-files=all"]));
  async function save(dir, state) {
    const temp = path.join(dir, "next.json");
    await fs.writeFile(temp, JSON.stringify(state), { mode: 0o600 });
    await fs.rename(temp, path.join(dir, "job.json"));
  }
  async function handle(
    action,
    { folder, id, step, sha, parallel = false, write = false },
  ) {
    if (
      [
        "history",
        "changes",
        "restore",
        "audit",
        "cleanup",
        "candidates",
      ].includes(action)
    )
      return require("./project-tools").tools({
        action,
        folder,
        sha,
        run,
        confirm,
        store,
        valid,
        head,
        clean,
      });
    if (action === "create") {
      if (typeof folder !== "string" || !path.isAbsolute(folder))
        throw Error("project");
      const root = await fs.realpath(folder);
      if (root === path.parse(root).root) throw Error("project");
      if (!(await confirm("create", root))) return null;
      const prefix = await run(root, ["rev-parse", "--show-prefix"]);
      const repo = await fs.realpath(
        await run(root, ["rev-parse", "--show-toplevel"]),
      );
      const relative = path.relative(repo, store);
      if (
        relative !== ".." &&
        !relative.startsWith(".." + path.sep) &&
        !path.isAbsolute(relative)
      )
        throw Error("storage");
      const start = await head(repo);
      if (!(await clean(repo))) throw Error("dirty");
      const id = randomUUID(),
        dir = path.join(store, id);
      await fs.mkdir(dir, { recursive: true, mode: 0o700 });
      await save(dir, { root, repo, prefix, start, tip: start, steps: {} });
      return { id, root };
    }
    if (!valid(id)) throw Error("job");
    const dir = await fs.realpath(path.join(store, id));
    const job = JSON.parse(
      await fs.readFile(path.join(dir, "job.json"), "utf8"),
    );
    const { repo, start, tip } = job;
    if (job.applied) return { applied: true };
    if (action === "preview" || action === "apply") {
      const files = (
        await run(repo, [
          "diff",
          "--no-ext-diff",
          "--no-textconv",
          "--name-only",
          "-z",
          start,
          tip,
        ])
      )
        .split("\0")
        .filter(Boolean);
      if (action === "preview" || !files.length) return { files };
      if (!(await confirm("apply", repo, files))) return null;
      if ((await head(repo)) !== start || !(await clean(repo)))
        throw Error("changed");
      const patch = path.join(dir, "changes.patch");
      await run(repo, [
        "diff",
        "--binary",
        "--no-ext-diff",
        "--no-textconv",
        "--output=" + patch,
        start,
        tip,
      ]);
      await run(repo, ["apply", "--check", patch]);
      await run(repo, ["apply", patch]);
      job.applied = true;
      await save(dir, job);
      return { applied: true };
    }
    if (!valid(step)) throw Error("step");
    const tree = path.join(dir, step),
      folderPath = path.join(tree, job.prefix);
    const prior = job.steps[step];
    if (action === "prepare") {
      if (!prior) {
        await run(repo, ["worktree", "add", "--detach", tree, tip]);
        job.steps[step] = {
          parallel: parallel === true,
          write: write === true,
          base: tip,
        };
        await save(dir, job);
      }
      if (
        (await fs.realpath(tree)) !== tree ||
        (await fs.realpath(folderPath)) !== folderPath
      )
        throw Error("tree");
      return { tree: folderPath };
    }
    if (action !== "finish" || !prior) throw Error("step");
    if (prior.done) return { tip: prior.done };
    if (!prior.parallel && prior.base !== tip) throw Error("changed");
    if (prior.write) {
      // Use an isolated index, never change the user's staging area or branch.
      const temp = path.join(dir, step + ".index");
      const index = { GIT_INDEX_FILE: temp };
      if ((await fs.realpath(tree)) !== tree) throw Error("tree");
      await run(tree, ["read-tree", prior.base], index);
      await run(tree, ["add", "-A", "--", job.prefix || "."], index);
      let snapshot = await run(tree, ["write-tree"], index);
      if (prior.base !== tip) {
        const names = async (target) =>
          (
            await run(repo, [
              "diff",
              "--no-renames",
              "--name-only",
              "-z",
              prior.base,
              target,
            ])
          )
            .split("\0")
            .filter(Boolean);
        const touched = new Set(await names(tip));
        const changes = await names(snapshot);
        if (changes.some((f) => touched.has(f))) return { error: "overlap" };
        await run(tree, ["read-tree", tip], index);
        if (changes.length)
          await run(
            tree,
            ["--literal-pathspecs", "add", "-A", "--", ...changes],
            index,
          );
        snapshot = await run(tree, ["write-tree"], index);
      }
      if (snapshot !== (await run(repo, ["rev-parse", tip + "^{tree}"]))) {
        job.tip = await run(
          repo,
          [
            "-c",
            "user.name=GpCode",
            "-c",
            "user.email=team@gpcode.invalid",
            "commit-tree",
            snapshot,
            "-p",
            tip,
            "-m",
            "GpCode team handoff",
          ],
          index,
        );
        await run(repo, ["update-ref", "refs/gpcode/teams/" + id, job.tip]);
      }
    }
    prior.done = job.tip;
    await save(dir, job);
    return { tip: job.tip };
  }
  return async (action, data = {}) => {
    const key = data.id || "create";
    if (locks.has(key)) return { error: "busy" };
    locks.add(key);
    try {
      return await handle(action, data);
    } catch (e) {
      return {
        error: ["dirty", "changed", "storage", "tree", "project"].includes(
          e.message,
        )
          ? e.message
          : "git",
      };
    } finally {
      locks.delete(key);
    }
  };
}
module.exports = { teamGit };
