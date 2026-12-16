// Populate only an absent CLI cache. Codex owns subsequent refreshes.
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const exec = require("node:util").promisify(require("node:child_process").execFile);
const revision = "b81fd9eb0c96f5cfa06cab4479560bdec4c52592";
async function bootstrap(home, searchPath = process.env.PATH) {
  const tmp = path.join(home, ".tmp");
  const dest = path.join(tmp, "plugins");
  const sha = dest + ".sha";
  const exists = async file => {
    try { await fs.lstat(file); return true; }
    catch (e) { if(e.code !== "ENOENT") throw e; return false; }
  };
  await fs.mkdir(tmp,{recursive:true,mode:0o700});
  if (await exists(dest) || await exists(sha)) return;
  const stage = await fs.mkdtemp(path.join(tmp,"gp-catalog-"));
  const git = async (...args) => (await exec("git",args,{
    cwd:stage, timeout:120000, windowsHide:true,
    env:{...process.env,PATH:searchPath,GIT_TERMINAL_PROMPT:"0",GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:process.platform==="win32"?"NUL":"/dev/null"}
  })).stdout.trim();
  try {
    await git("init","-q");
    const local = path.join(os.homedir(),".codex",".tmp","plugins");
    const fetch = source => git("fetch","--depth=1","--no-tags",source,revision);
    try {
      if (!await exists(path.join(local,".git"))) throw Error("No cache");
      await fetch(local);
    } catch { await fetch("https://github.com/openai/plugins.git"); }
    if(await git("rev-parse","FETCH_HEAD") !== revision) throw Error("Catalog revision");
    await git("checkout","-q","--detach",revision);
    await fs.access(path.join(stage,".agents/plugins/api_marketplace.json"));
    if (await exists(dest) || await exists(sha)) return;
    await fs.rename(stage,dest);
    await fs.writeFile(sha,revision+"\n",{flag:"wx",mode:0o600});
  } finally {
    await fs.rm(stage,{recursive:true,force:true});
  }
}
module.exports={bootstrap};
