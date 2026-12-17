const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { teamGit } = require("../../packages/workbench/team-git");
const core = import("../../packages/workbench/team-core.mjs");

test("all three teams pass context, delegate questions and retry failed tests within bounds", async () => {
  const { newJob, advance, promptFor, writer, modes } = await core;
  for (const mode of [2, 3, 6]) {
    let job = newJob({ id: "job", mode, task: "add form" });
    assert.equal(job.queue.length, mode);
    for (const role of modes[mode]) {
      assert.equal(job.queue[0].role, role);
      assert.equal(
        writer(job.queue[0]),
        ["developer", "designer"].includes(role),
      );
      job = advance(job, "PASS\nreport " + role);
    }
    assert.equal(job.status, "done");
  }
  let j = newJob({ mode: 3, task: "feature" });
  j = advance(j, "PASS\nacceptance");
  assert.match(promptFor(j), /acceptance/);
  j = advance(j, "ASK:manager Is it optional?");
  assert.match(promptFor(j), /Is it optional/);
  j = advance(j, "PASS\nRequired");
  assert.match(promptFor(j), /Required/);
  for (let i = 0; i < 3; i++) {
    j = advance(j, "PASS\nimplemented");
    j = advance(j, "FAIL\nmissing input");
    if (i < 2) assert.match(promptFor(j), /missing input/);
  }
  assert.equal(j.status, "paused");
  assert.equal(j.repairs, 2);
});
test("auto routing avoids exhausted accounts and checks both spending limits", async () => {
  const { recommend, limitReason } = await core;
  const models = ["standard", "mini", "flash"].map((model) => ({
    selection: { instanceId: model, model },
  }));
  const entries = models.map(({ selection }, i) => ({
    instanceId: selection.instanceId,
    snapshot: { usageLimits: { windows: [{ usedPercent: [5, 100, 22][i] }] } },
  }));
  assert.equal(recommend(models, entries, "tester", 6), models[2]);
  assert.equal(recommend(models, entries, "developer", 6), models[0]);
  assert.equal(recommend(models, entries, "developer", 2), models[2]);
  const j = { limits: { calls: 4, budget: 1 }, spent: 0.85, requests: 2 };
  assert.equal(limitReason(j, 0.2), "budget");
  assert.equal(limitReason(j, 0.15), "");
  assert.equal(limitReason({ ...j, requests: 4 }, 0.01), "calls");
});
async function repo(t) {
  const dir = await fs.realpath(
    await fs.mkdtemp(path.join(require("node:os").tmpdir(), "gp team ")),
  );
  t.after(() => fs.rm(dir, { force: true, recursive: true, maxRetries: 5 }));
  const root = path.join(dir, "repo");
  await fs.mkdir(root);
  const run = (...args) =>
    require("node:child_process").execFileSync("git", args, { cwd: root });
  run("init", "-q", "--template=");
  await fs.writeFile(path.join(root, "a.txt"), "original\n");
  run("add", ".");
  run(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.com",
    "commit",
    "--no-gpg-sign",
    "-qm",
    "base",
  );
  const base = path.join(dir, "data"),
    start = () => teamGit({ base, confirm: async () => true });
  return { root, start, base };
}
test("detached worktrees transfer changes across restart without touching the original until approval", async (t) => {
  const { root, start, base } = await repo(t);
  const request = start();
  const { id } = await request("create", { folder: root });
  assert.ok(id);
  const edit = { id, step: randomUUID(), write: true };
  const { tree } = await request("prepare", edit);
  assert.ok(tree);
  await fs.writeFile(path.join(tree, "a.txt"), "changed\n");
  await fs.writeFile(path.join(tree, "b.txt"), "new\n");
  const saved = await request("finish", edit);
  assert.ok(saved.tip);
  const resume = start();
  assert.deepEqual(await resume("finish", edit), saved);
  const check = { id, step: randomUUID(), write: false };
  const { tree: tester } = await resume("prepare", check);
  assert.notEqual(tree, tester);
  const read = (where) => fs.readFile(path.join(where, "a.txt"), "utf8");
  assert.equal(await read(tester), "changed\n");
  await fs.writeFile(path.join(tester, "a.txt"), "ignored\n");
  await resume("finish", check);
  assert.deepEqual((await resume("preview", { id })).files, ["a.txt", "b.txt"]);
  assert.equal(
    await teamGit({ base, confirm: async () => false })("apply", { id }),
    null,
  );
  assert.equal(await read(root), "original\n");
  assert.equal((await resume("apply", { id })).applied, true);
  assert.equal(await read(root), "changed\n");
  assert.equal(await fs.readFile(path.join(root, "b.txt"), "utf8"), "new\n");
});
test("no changes applied over local edits; reject traversal and dirty projects", async (t) => {
  const { root, start } = await repo(t),
    request = start();
  const { id } = await request("create", { folder: root });
  const edit = { id, step: randomUUID(), write: true };
  assert.ok((await request("prepare", { id, step: "../escape" })).error);
  const { tree } = await request("prepare", edit);
  await fs.writeFile(path.join(tree, "a.txt"), "team");
  await request("finish", edit);
  await fs.writeFile(path.join(root, "a.txt"), "local");
  assert.equal((await request("create", { folder: root })).error, "dirty");
  assert.equal((await request("apply", { id })).error, "changed");
  assert.equal(await fs.readFile(path.join(root, "a.txt"), "utf8"), "local");
});
test("parallel reports feed debate and consensus before implementation", async () => {
  const { newJob, advance, promptFor, writer } = await core;
  let j = newJob({ mode: 6, task: "build", parallel: true, debate: true });
  for (const report of ["proposal", "risks", "objections", "decision"]) {
    assert.equal(writer(j.queue[0]), false);
    j = advance(j, "PASS " + report);
    assert.match(promptFor(j), new RegExp(report));
  }
  assert.equal(j.queue[2].pair, true);
});
test("parallel writers combine disjoint edits and stop on overlap", async (t) => {
  const { root, start } = await repo(t),
    call = start(),
    { id } = await call("create", { folder: root });
  const tasks = [];
  for (const name of ["a.txt", "b.txt", "a.txt"]) {
    const data = { id, step: randomUUID(), write: true, parallel: true };
    const { tree } = await call("prepare", data);
    await fs.writeFile(path.join(tree, name), data.step);
    tasks.push(data);
  }
  for (const data of tasks.slice(0, 2))
    assert.ok((await call("finish", data)).tip);
  assert.equal((await call("finish", tasks[2])).error, "overlap");
  assert.ok((await call("apply", { id })).applied);
  assert.equal(
    await fs.readFile(path.join(root, "a.txt"), "utf8"),
    tasks[0].step,
  );
  assert.equal(
    await fs.readFile(path.join(root, "b.txt"), "utf8"),
    tasks[1].step,
  );
});
test("history restores only a clean project after approval; audit flags references", async (t) => {
  const { root: folder, start, base } = await repo(t),
    call = start(),
    data = { folder };
  const sha = (await call("history", data)).commits[0].hash;
  await fs.writeFile(
    path.join(folder, "package.json"),
    '{"dependencies":{"unused":"1"}}',
  );
  assert.deepEqual((await call("audit", data)).unused, ["unused"]);
  assert.equal(
    (await call("restore", { folder, sha: "--help" })).error,
    "project",
  );
  const git = (...args) =>
    require("node:child_process").execFileSync("git", args, { cwd: folder });
  git("add", ".");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.com",
    "commit",
    "--no-gpg-sign",
    "-qm",
    "new",
  );
  const deny = teamGit({ base, confirm: async (a) => a !== "restoreFiles" });
  assert.equal(await deny("restore", { folder, sha }), null);
  await fs.writeFile(path.join(folder, "local"), "keep");
  assert.equal((await call("restore", { folder, sha })).error, "dirty");
  await fs.unlink(path.join(folder, "local"));
  assert.deepEqual((await call("restore", { folder, sha })).restored, [
    "D\tpackage.json",
  ]);
  assert.equal((await call("history", data)).commits.length, 2);
});
test("cleanup keeps changed trees and removes only clean applied ones", async (t) => {
  const { root: folder, start } = await repo(t),
    call = start(),
    { id } = await call("create", { folder });
  for (const write of [true, false]) {
    const data = { id, step: randomUUID(), write };
    const { tree } = await call("prepare", data);
    if (write) await fs.writeFile(path.join(tree, "a.txt"), "new");
    await call("finish", data);
  }
  assert.deepEqual((await call("candidates", { folder })).trees, []);
  await call("apply", { id });
  assert.equal((await call("cleanup", { folder })).removed.length, 1);
  assert.equal((await call("candidates", { folder })).trees.length, 0);
});
test("local preview only accepts loopback HTTP apps on a separate port", () => {
  const { localURL } = require("../../packages/workbench/preview");
  const engine = "http://localhost:9000";
  for (const url of [
    "https://example.com:123",
    "javascript:alert(1)",
    "file:///tmp/foo",
    "http://127.0.0.1:9000",
    "http://me@localhost:3456",
  ])
    assert.throws(() => localURL(url, engine));
  assert.equal(localURL("http://localhost:3456", engine).port, "3456");
});
