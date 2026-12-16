// Codex applies different marketplaces to a signed-in chat and the shared installer.
// Expose reviewed skill directories and the exact OAuth service to both runtimes.
const fs = require("node:fs");
const path = require("node:path");
const {randomUUID} = require("node:crypto");
const url = "https://mcp.canva.com/mcp";
const block = '\n# GpCode managed Canva\n[mcp_servers.canva]\nurl = "' + url + '"\n# End GpCode Canva\n';
const supported = new Set(["canva","build-web-apps","build-web-data-visualization","build-macos-apps","remotion"]);
function valid(name,root) {
  if(!supported.has(name) || !root) return false;
  try {
    const file = ref=>path.join(root,ref);
    const meta=JSON.parse(fs.readFileSync(file(".codex-plugin/plugin.json"),"utf8"));
    if(meta.name!==name || !meta.skills || !fs.readdirSync(file("skills")).some(k=>fs.existsSync(file("skills/"+k+"/SKILL.md")))) return false;
    if(name==="canva") return JSON.parse(fs.readFileSync(file(".mcp.json"),"utf8")).mcpServers.canva.url===url;
    return !meta.apps && !meta.mcpServers && !meta.hooks &&
      ![".app.json",".mcp.json","hooks.json"].some(f=>fs.existsSync(file(f)));
  } catch {return false;}
}
function link(target,dest,directory) {
  const stat=fs.lstatSync(dest,{throwIfNoEntry:false});
  if(stat) {
    if(stat.isSymbolicLink() && path.resolve(path.dirname(dest),fs.readlinkSync(dest))===target) return;
    throw Error("profile conflict");
  }
  fs.symlinkSync(target,dest,directory?"junction":"file");
}
function profiles(base) {
  const file=path.join(base,"userdata/settings.json");
  if(!fs.existsSync(file))return [];
  const {providerInstances={}}=JSON.parse(fs.readFileSync(file,"utf8"));
  const accounts=[];
  for(const provider of Object.values(providerInstances)) {
    const shadow=provider.config?.shadowHomePath;
    if(provider.driver!=="codex" || provider.enabled===false || provider.config?.homePath!==path.join(base,"shared-codex")) continue;
    if(!shadow) {accounts.push(provider.config.homePath);continue;}
    if(path.dirname(shadow)===path.join(base,"accounts") && fs.lstatSync(shadow,{throwIfNoEntry:false})?.isDirectory()) accounts.push(shadow);
  }
  return [...new Set(accounts)];
}
function configure(base,items) {
  const home=path.join(base,"shared-codex");
  const skills=path.join(home,"skills");
  fs.mkdirSync(skills,{recursive:true});
  const active=new Map();
  for(const item of items) {
    if(!item.installed || !item.enabled || !supported.has(item.name) ||
        !["openai-api-curated","openai-curated"].includes(item.market) ||
        !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(item.version)) continue;
    const root=path.join(home,"plugins/cache",item.market,item.name,item.version);
    if(valid(item.name,root)) active.set(item.name,path.join(root,"skills"));
  }
  const config=path.join(home,"config.toml");
  const stat=fs.lstatSync(config,{throwIfNoEntry:false});
  if(stat && !stat.isFile()) throw Error("profile conflict");
  const before=stat ? fs.readFileSync(config,"utf8") : "";
  let next=before;
  if(active.has("canva")) {
    if(!/^\s*\[mcp_servers\.["']?canva["']?\]/m.test(before)) next+=block;
  } else next=next.replace(block,"");
  if(before!==next) {
    const temp=config+"."+randomUUID();
    fs.writeFileSync(temp,next,{mode:0o600,flag:"wx"});
    try {
      if((fs.existsSync(config)?fs.readFileSync(config,"utf8"):"")!==before) throw Error("profile changed");
      fs.renameSync(temp,config);
    } finally { fs.rmSync(temp,{force:true}); }
  }
  for(const name of supported) {
    const dest=path.join(skills,"gpcode-"+name);
    const target=active.get(name);
    if(fs.lstatSync(dest,{throwIfNoEntry:false})?.isSymbolicLink()) {
      const old=fs.readlinkSync(dest);
      if(old!==target && old.startsWith(path.join(home,"plugins/cache")+path.sep)) fs.unlinkSync(dest);
    }
    if(target) link(target,dest,true);
  }
  // Match the workbench auth overlay. Never link or copy account credentials.
  if (fs.existsSync(config)) for(const shadow of profiles(base)) {
    if(shadow===home) continue;
    link(config,path.join(shadow,"config.toml"),false);
    link(skills,path.join(shadow,"skills"),true);
  }
  return active;
}
function bridge(base,run) {
  return async (items,login=false)=>{
    const active=configure(base,items);
    for(const item of items) if(item.installed) item.chat=active.has(item.name)?"skills":"unsupported";
    if(!active.has("canva")) return;
    const canva=items.find(i=>i.installed && i.name==="canva");
    canva.chat="unavailable";
    const status=async()=>{
      const servers=await run("codex",["list","--json"],"mcp");
      return servers.find(s=>s.name==="canva" && s.enabled && s.transport?.url===url);
    };
    let server=await status();
    if(!server) return;
    if(login) {
      await run("codex",["login","canva"],"mcp");
      server=await status();
    }
    if(!server) return;
    if (server.auth_status==="not_logged_in") {canva.chat="login";return;}
    const homes=profiles(base);
    if(!homes.length) homes.push(path.join(base,"shared-codex"));
    const counts=await Promise.all(homes.map(home=>run("codex",[],"probe",home)));
    canva.tools=Math.min(...counts);
    canva.chat=canva.tools>0?"ready":"unavailable";
  };
}
module.exports={configure,valid,bridge,url,supported};

// Query the same Codex protocol as the chat. No inference request or user text.
function toolCount(exe,options) {
  return new Promise(resolve=>{
    const child=require("node:child_process").spawn(exe,["app-server"],{
      env:options.env,cwd:options.cwd,windowsHide:true,stdio:["pipe","pipe","ignore"]
    });
    const lines=require("node:readline").createInterface({input:child.stdout});
    const timer=setTimeout(()=>finish(0),20000);
    let done=false;
    function finish(n){
      if(done)return;
      done=true;
      clearTimeout(timer);
      lines.close();
      child.kill();
      resolve(n);
    }
    const send=message=>child.stdin.write(JSON.stringify(message)+"\n");
    child.on("error",()=>finish(0));
    child.on("exit",()=>finish(0));
    child.stdin.on("error",()=>finish(0));
    lines.on("line",line=>{
      try{
        const msg=JSON.parse(line);
        if(msg.id===1 && msg.result){
          send({method:"initialized"});
          send({id:2,method:"mcpServerStatus/list",params:{}});
        } else if(msg.id===2){
          const server=msg.result?.data?.find(s=>s.name==="canva");
          finish(Object.keys(server?.tools||{}).length);
        }
      } catch {finish(0);}
    });
    send({id:1,method:"initialize",params:{clientInfo:{name:"gpcode_check",version:"1.1.7"},capabilities:{experimentalApi:true}}});
  });
}
module.exports.toolCount=toolCount;
