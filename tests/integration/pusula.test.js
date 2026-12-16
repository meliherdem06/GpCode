const test=require("node:test");
const assert=require("node:assert/strict");
const {EventEmitter}=require("node:events");
const {assistant}=require("../../packages/workbench/pusula");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
test("Pusula isolates profile history, reads only, cancels and restores results",async t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),"pusula-"));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const homePath=path.join(base,"shared-codex");
  const providerInstances={};
  for(const id of ["one","two"]){
    const shadowHomePath=path.join(base,"accounts",id);
    fs.mkdirSync(shadowHomePath,{recursive:true});
    fs.writeFileSync(path.join(shadowHomePath,"auth.json"),"{}");
    providerInstances[id]={driver:"codex",config:{homePath,shadowHomePath}};
  }
  fs.mkdirSync(path.join(base,"userdata"));
  fs.writeFileSync(path.join(base,"userdata/settings.json"),JSON.stringify({providerInstances}));
  let child,output,input;
  const opts={base,resources:base,choose:async()=>base,launch:(exe,args,options)=>{
    assert.equal(args[args.indexOf("--sandbox")+1],"read-only");
    assert.equal(options.env.CODEX_HOME,providerInstances.one.config.shadowHomePath);
    assert.equal(options.env.OPENAI_API_KEY,undefined);
    assert.equal(options.cwd,base);
    output=args[args.indexOf("-o")+1];
    child=new EventEmitter();
    child.stdin=Object.assign(new EventEmitter(),{end:text=>{input=text;}});
    options.signal.addEventListener("abort",()=>child.emit("close",1));
    return child;
  }};
  const {request}=assistant(opts);
  const [{id:a},{id:b}]=await request("profiles");
  await assert.rejects(request("send","unknown","hi"));
  await request("folder",a);
  await request("profile",a,{name:"Ada",instructions:"Kısa yaz"});
  assert.equal((await request("send",a,"ilk")).busy,true);
  assert.match(input,/Kısa yaz/);
  await assert.rejects(request("send",a,"again"));
  fs.writeFileSync(output,"Yanıt");child.emit("close",0);
  assert.equal((await assistant(opts).request("state",a)).turns[0].answer,"Yanıt");
  assert.equal((await request("state",b)).turns.length,0);
  await request("send",a,"ikinci");
  assert.match(input,/Yanıt/);
  await request("stop",a);
  assert.equal((await request("state",a)).turns[1].error,"stopped");
  assert.deepEqual((await request("clear",a)).turns,[]);
});
