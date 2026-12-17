const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const path=require("node:path");
const os=require("node:os");
const {projectMap}=require("../../packages/workbench/project-map");
const core=import("../../packages/workbench/studio-core.mjs");

test("notes and quota samples are isolated, bounded and ignore unavailable data",async t=>{
  const {key,remember,save,samples,catalog}=await core;
  const old=Object.getOwnPropertyDescriptor(globalThis,"localStorage"),db=new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}});
  t.after(()=>{if(old)Object.defineProperty(globalThis,"localStorage",old);else delete globalThis.localStorage;});
  const id=key("env","project");
  save("memory:"+id,{enabled:true,text:"use npm"});
  assert.match(remember(id,"run tests"),/use npm/);
  assert.equal(remember(key("env2","project"),"run"),"run");
  assert.equal(remember(id," /help")," /help");
  const profile=(id,used)=>({enabled:true,status:"ready",isAvailable:true,instanceId:id,
    models:[{slug:"demo"},{slug:"hidden",isHidden:true}],snapshot:{auth:{email:id},usageLimits:{
      checkedAt:"2026-01-01T01:00:00Z",windows:[{usedPercent:used},{usedPercent:5}]}}});
  const rows=[profile("low",92),{instanceId:"missing"},profile("high",20)];
  assert.deepEqual(samples(rows).map(a=>a.left),[80,8,null]);
  assert.equal(samples(rows)[0].history.length,1);
  assert.equal(catalog(rows).length,2);
  rows[2].snapshot.usageLimits.unavailable=true;
  assert.equal(samples(rows).find(x=>x.id==="high").left,null);
});

test("transfer and terminal excerpts exclude internal messages and redact common credentials",async()=>{
  const {recent,terminal,lastError}=await core;
  assert.equal(recent([{role:"system",text:"hidden"},{role:"assistant",text:"ok"}]),"assistant: ok");
  assert.equal(recent([{role:"user",text:"a".repeat(9000)}]).length,8000);
  terminal("test","error: token=sample\nBearer value");
  assert.doesNotMatch(lastError("test"),/sample|value/);
  assert.equal(lastError("other"),"");
});

test("independent turns preserve approval and rollback uses the immediate predecessor only",async()=>{
  const {createTurn,rollBackPoint}=await core;
  const jobs=["a","b","c"].map(id=>createTurn({id,project:"p",selection:{instanceId:id,model:"m"},prompt:"review",plan:true,messageId:"m"+id}));
  assert.equal(new Set(jobs.map(j=>j.threadId)).size,3);
  for(const j of jobs){
    assert.equal(j.bootstrap.createThread.projectId,"p");
    assert.equal(j.runtimeMode,"approval-required");
    assert.equal(j.interactionMode,"plan");
  }
  const projection={runs:[{id:"a",ordinal:1,userMessageId:"ma"},{id:"b",ordinal:2,userMessageId:"mb"}]};
  assert.equal(rollBackPoint(projection,new Map([[null,0]])),null);
  assert.deepEqual(rollBackPoint(projection,new Map([["a",1]])),{ordinal:1,message:"mb"});
});

test("project map follows source imports, excludes dependencies and drops deleted files",async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),"gp-map-"));
  t.after(()=>fs.rm(root,{recursive:true,force:true,maxRetries:5}));
  await fs.mkdir(path.join(root,"node_modules"));
  await fs.writeFile(path.join(root,"node_modules","hidden.js"),"");
  await fs.writeFile(path.join(root,"main.ts"),'import "./helper.js"');
  await fs.writeFile(path.join(root,"helper.ts"),"");
  const cache=new Map();
  const first=await projectMap(root,cache);
  assert.deepEqual(first.edges,[["main.ts","helper.ts"]]);
  assert.equal(first.names.length,2);
  await fs.unlink(path.join(root,"helper.ts"));
  assert.deepEqual((await projectMap(root,cache)).edges,[]);
  assert.equal(cache.size,1);
});

test("project map matches Git changes relative to the opened folder, including nested paths", async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "gp-map-git-"));
  t.after(() => fs.rm(root, {recursive:true, force:true, maxRetries:5}));
  const git = (...args) => require("node:child_process").execFileSync("git", args, {
    cwd:root, windowsHide:true,
  });
  const folder = "apps/web ui";
  const project = path.join(root, folder);
  await fs.mkdir(path.join(project, folder), {recursive:true});
  git("init", "-q", "--template=");
  for (const name of ["main.ts", "stage.ts", folder+"/main.ts", "clean.ts"]) {
    await fs.writeFile(path.join(project,name), "export default 1;\n");
  }
  git("add", ".");
  git("-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "--no-gpg-sign", "-qm", "baseline");
  await fs.writeFile(path.join(project,"main.ts"), "export default 2;\n");
  await fs.writeFile(path.join(project,"stage.ts"), "export default 3;\n");
  git("add", folder+"/stage.ts");
  await fs.writeFile(path.join(project,"new file.ts"), "");
  await fs.writeFile(path.join(root,"outside.ts"), "");
  const changed = ["main.ts", "new file.ts", "stage.ts"];
  assert.deepEqual((await projectMap(project)).dirty.sort(), changed);
  assert.deepEqual((await projectMap(root)).dirty.sort(),
    [...changed.map(name => folder+"/"+name), "outside.ts"].sort());
});
