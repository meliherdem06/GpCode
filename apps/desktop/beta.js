const fs = require("node:fs");
const fsp = fs.promises;
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");
const { promisify } = require("node:util");
const exec = promisify(require("node:child_process").execFile);
const repo = "meliherdem06/GpCode";
const format = /^v(\d+\.\d+\.\d+)-beta\.([1-9]\d*)$/;
const compare = (a,b) => a.localeCompare(b,"en",{numeric:true});
function candidate(list, version, current, platform, arch) {
  if(!Array.isArray(list)) throw Error("Invalid release list");
  const candidates=[];
  for(const release of list) {
    const tag=release.tag_name;
    const match=format.exec(tag);
    if(!match || release.draft || release.prerelease!==true ||
      compare(match[1],version)<0 || (current && compare(tag,current)<=0)) continue;
    const name=platform==="darwin" ? "GpCode-"+arch+".dmg" : "GpCode-Windows-"+match[1]+"-x64.exe";
    const asset=release.assets?.find(a=>a.name===name && a.state==="uploaded");
    if(asset) candidates.push({tag,asset,name});
  }
  const selected=candidates.sort((a,b)=>compare(b.tag,a.tag))[0];
  if(!selected)return;
  const {asset,tag,name}=selected;
  if(!/^sha256:[a-f0-9]{64}$/.test(asset.digest) || !Number.isSafeInteger(asset.size) ||
      asset.size<1 || asset.size>2**31) throw Error("Missing integrity metadata");
  return {tag,size:asset.size,digest:asset.digest.slice(7),
    file:"GpCode-"+tag.slice(1)+"-"+arch+path.extname(name),
    url:"https://github.com/"+repo+"/releases/download/"+tag+"/"+name};
}

async function verify(file,platform) {
  if(platform==="darwin"){
    const options={timeout:120000};
    await exec("/usr/bin/codesign",["--verify","--strict",
      '-R=anchor apple generic and certificate leaf[subject.OU] = "W2S5HW9GBG" and certificate leaf[field.1.2.840.113635.100.6.1.13] exists',file],options);
    await exec("/usr/sbin/spctl",["--assess","--type","open","--context","context:primary-signature",file],options);
  } else {
    await fsp.writeFile(file+":Zone.Identifier","[ZoneTransfer]\r\nZoneId=3\r\n");
  }
}

async function save(pkg,folder,fetch,signal,progress,platform,assess=verify) {
  const dest=path.join(folder,pkg.file);
  const tmp=path.join(folder,".gpcode-"+randomUUID()+path.extname(dest));
  const existing=await fsp.lstat(dest).catch(e=>{if(e.code!=="ENOENT")throw e;});
  if(existing && (!existing.isFile() || existing.size!==pkg.size)) throw Error("Conflict");
  let total=0;
  const hash=createHash("sha256");
  let handle;
  try {
    let stream;
    if(existing) stream=fs.createReadStream(dest,{signal});
    else {
      const response=await fetch(pkg.url,{signal,credentials:"omit",cache:"no-store"});
      if(!response.ok || !response.body) throw Error("Download failed");
      handle=await fsp.open(tmp,"wx",0o600);
      stream=response.body;
    }
    for await(const chunk of stream) {
      signal.throwIfAborted();
      total+=chunk.length;
      if(total>pkg.size)throw Error("Oversized");
      hash.update(chunk);
      if(handle) await handle.writeFile(chunk);
      progress(total,existing!=null);
    }
    if(handle)await handle.close();
    if(total!==pkg.size || hash.digest("hex")!==pkg.digest) throw Error("Integrity");
    signal.throwIfAborted();
    await assess(existing?dest:tmp,platform);
    signal.throwIfAborted();
    if(!existing)await fsp.link(tmp,dest);
    return dest;
  } finally {
    if(handle){await handle.close().catch(()=>{});await fsp.rm(tmp,{force:true});}
  }
}

function betaChannel(win,api,publish,platform=process.platform,arch=process.arch) {
  const {app,net,shell}=api;
  let pref,installed,enabled=false,active,downloaded;
  try {
    pref=path.join(app.getPath("userData"),"beta-channel.json");
    if(process.resourcesPath){
      const file=path.join(process.resourcesPath,"gpcode-beta.txt");
      if(fs.existsSync(file)){
        const tag=fs.readFileSync(file,"utf8").trim();
        if(format.test(tag)) installed=tag;
      }
    }
    enabled=fs.existsSync(pref)?JSON.parse(fs.readFileSync(pref,"utf8")).enabled===true:!!installed;
  } catch { enabled=false; }
  const state=()=>({enabled,installed,available:!!pref && !process.windowsStore,downloaded:!!downloaded});
  function report(msg,phase,next,extra) {
    if(!win.isDestroyed())publish(msg,false,next,phase==="error",phase,extra);
  }
  async function check() {
    if(!enabled || active || win.isDestroyed())return;
    const controller=new AbortController();
    active=controller;
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(30*60*1000)]);
    let pkg;
    try {
      report("Beta sürümü aranıyor…","checking");
      const response=await net.fetch("https://api.github.com/repos/"+repo+"/releases?per_page=30",{
        signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),credentials:"omit",cache:"no-store"});
      if(!response.ok)throw Error("Release lookup failed");
      pkg=candidate(await response.json(),app.getVersion(),installed,platform,arch);
      signal.throwIfAborted();
      if(!pkg){downloaded=null;return report("Bu cihaz için yeni beta yok.");}
      let last=-1;
      downloaded=null;
      downloaded=await save(pkg,app.getPath("downloads"),(...args)=>net.fetch(...args),signal,(transferred,exists)=>{
        const percent=Math.floor(transferred*100/pkg.size);
        if(last===percent)return;
        last=percent;
        report(exists || percent===100?"Beta doğrulanıyor…":"Beta indiriliyor · %"+percent,
          exists || percent===100?"preparing":"downloading",pkg.tag,{transferred,total:pkg.size,percent});
      },platform);
      if(active===controller)report("Beta indirildi · İndirilenler’de göster","beta-ready",pkg.tag);
    } catch(e) {
      if(active===controller) report(pkg?"Beta indirilemedi veya doğrulanamadı. Aynı adlı dosyayı ve bağlantını kontrol et.":"Beta listesi alınamadı veya paket bilgisi geçersiz.","error");
    } finally {if(active===controller)active=null;}
  }
  win.once("closed",()=>{active?.abort();active=null;});
  function action(op,locked=false) {
    if(op==="beta-state")return state();
    if(op==="beta-show" || (op==="menu" && downloaded && enabled)){
      if(downloaded && fs.existsSync(downloaded))shell.showItemInFolder(downloaded);
      else {downloaded=null;void check();}
      return state();
    }
    if(op==="beta-on" || op==="beta-off"){
      if(!state().available || (locked && op==="beta-on"))return {...state(),blocked:true};
      const next=op==="beta-on";
      fs.writeFileSync(pref,JSON.stringify({enabled:next}),{mode:0o600});
      enabled=next;
      if(!enabled){
        active?.abort();active=null;downloaded=null;
        report("Kararlı sürüm kanalı etkin.");
      } else void check();
    } else if(op==="beta-check") void check();
    return state();
  }
  return {action,check,get enabled(){return enabled;}};
}
module.exports={betaChannel,candidate,save};
