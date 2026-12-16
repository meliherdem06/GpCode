const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {EventEmitter} = require("node:events");
const {createHash} = require("node:crypto");
const {betaChannel,candidate,save}=require("../../apps/desktop/beta");
const bytes=Buffer.from("test fixture");
const digest="sha256:"+createHash("sha256").update(bytes).digest("hex");
const release=(tag="v1.1.8-beta.1")=>({
  tag_name:tag, prerelease:true, draft:false,
  assets:["GpCode-arm64.dmg","GpCode-x64.dmg","GpCode-Windows-1.1.8-x64.exe"].map(name=>({
    name,digest,size:bytes.length,state:"uploaded",browser_download_url:"https://example.org"
  }))
});
function folder(t){
  const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"gp-beta-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
const select=(list,installed)=>candidate(list,"1.1.7",installed,"darwin","arm64");
test("beta selects signed-channel naming, numeric order, CPU and fixed origin",()=>{
  const list=[release("v1.1.8-beta.10"),release("v1.1.8-beta.9"),release("v1.1.9"),
    {...release("v2.0.0-beta.1"),draft:true},{...release("v3.0.0-beta.2"),prerelease:false}];
  assert.equal(select(list).url,"https://github.com/meliherdem06/GpCode/releases/download/v1.1.8-beta.10/GpCode-arm64.dmg");
  assert.equal(select(list,"v1.1.8-beta.10"),undefined);
  assert.equal(select([release("v1.1.6-beta.99")]),undefined);
  assert.match(candidate(list,"1.1.7",null,"win32","x64").url,/x64.exe$/);
  const bad=release(); delete bad.assets[0].digest;
  assert.throws(()=>select([bad]));
});
test("verify before exposing package, refuse bad signature, digest and overwrites",async t=>{
  const dir=folder(t),pkg=select([release()]);
  let count=0;
  const download=(buf,verify)=>save(pkg,dir,async()=>{
    count++; return new Response(buf);
  },new AbortController().signal,()=>{},"darwin",verify);
  await assert.rejects(download(Buffer.alloc(bytes.length),async()=>{}),/Integrity/);
  await assert.rejects(download(bytes,async()=>{throw Error("signature");}),/signature/);
  assert.deepEqual(fs.readdirSync(dir),[]);
  const file=await download(bytes,async()=>{});
  assert.deepEqual(fs.readFileSync(file),bytes);
  assert.equal(await download(bytes,async()=>{}),file);
  assert.equal(count,3);
  fs.writeFileSync(file,"user file");
  await assert.rejects(download(bytes,async()=>{}),/Conflict/);
  assert.equal(fs.readFileSync(file,"utf8"),"user file");
});
test("channel persists, starts immediately, cancels and leaves stable settings alone",async t=>{
  const dir=folder(t);
  const win=Object.assign(new EventEmitter(),{isDestroyed:()=>false});
  const api={app:{getPath:()=>dir,getVersion:()=>"1.1.7"},net:{
    fetch:async(_,options)=>{signal=options.signal;return new Promise((_,reject)=>signal.addEventListener("abort",()=>reject(Error("closed"))));}
  }};
  let signal;
  const make=()=>betaChannel(win,api,()=>{},"darwin","arm64");
  const beta=make();
  assert.equal(beta.enabled,false);
  assert.equal(beta.action("beta-on",true).blocked,true);
  beta.action("beta-on");
  assert.equal(signal.aborted,false);
  assert.equal(make().enabled,true);
  beta.action("beta-off");
  assert.equal(signal.aborted,true);
  assert.equal(make().enabled,false);
  win.emit("closed");
});
test("stable updater resumes on beta opt-out",async t=>{
  const dir=folder(t);
  const win=Object.assign(new EventEmitter(),{isDestroyed:()=>false,webContents:Object.assign(new EventEmitter(),{send(){}})});
  const urls=[];
  const run=require("../../apps/desktop/updates").updates(win,{
    app:{getPath:()=>dir,getVersion:()=>"1.1.7"},
    net:{fetch:async url=>{urls.push(url);return Response.json(url.includes("?")?[]:{tag_name:"v1.1.7"});}}
  });
  t.after(()=>win.emit("closed"));
  run("beta-on");
  await new Promise(resolve=>setImmediate(resolve));
  run("beta-off");
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(urls[0],/releases\?per_page/);
  assert.match(urls[1],/releases\/latest$/);
});
