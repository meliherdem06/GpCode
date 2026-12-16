// One local conversation per configured Codex account. No renderer-provided paths.
const fs=require("node:fs");
const path=require("node:path");
const {createHash,randomUUID}=require("node:crypto");
const {spawn}=require("node:child_process");

function assistant({base,resources,choose,launch=spawn}) {
  const root=path.join(base,"pusula");
  const work=new Map(),folders=new Map();
  function accounts(){
    const settings=JSON.parse(fs.readFileSync(path.join(base,"userdata/settings.json"),"utf8"));
    const shared=path.join(base,"shared-codex");
    return Object.entries(settings.providerInstances||{}).flatMap(([key,p])=>{
      if(p.driver!=="codex" || p.enabled===false || p.config?.homePath!==shared)return [];
      const home=p.config.shadowHomePath||shared;
      if(home!==shared && path.dirname(home)!==path.join(base,"accounts"))return [];
      if(!fs.lstatSync(home,{throwIfNoEntry:false})?.isDirectory())return [];
      const id=createHash("sha256").update(JSON.stringify([key,home])).digest("hex");
      return [{id,label:p.displayName||key,home}];
    });
  }
  function save(file,state){
    const tmp=file+"."+randomUUID();
    try{
      fs.writeFileSync(tmp,JSON.stringify(state),{mode:0o600,flag:"wx"});
      fs.renameSync(tmp,file);
    }finally{fs.rmSync(tmp,{force:true});}
  }
  async function request(op,id,value){
    const profiles=accounts();
    if(op==="profiles")return profiles.map(({id,label})=>({id,label}));
    const profile=profiles.find(p=>p.id===id);
    if(!profile)throw Error("Codex hesabı seç.");
    fs.mkdirSync(root,{recursive:true,mode:0o700});
    const file=path.join(root,id+".json");
    const state=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,"utf8")):{name:"Pusula",instructions:"",turns:[]};
    const task=work.get(id);
    const snapshot=()=>({...state,busy:work.has(id),folder:folders.get(id)?path.basename(folders.get(id)):null});
    if(op==="state")return snapshot();
    if(op==="stop"){task?.abort();return snapshot();}
    if(task)throw Error("Görev devam ediyor.");
    if(op==="folder"){
      const folder=await choose();
      if(folder)folders.set(id,folder);
      return snapshot();
    }
    if(op==="unset"){folders.delete(id);return snapshot();}
    if(op==="clear"){state.turns=[];save(file,state);return snapshot();}
    if(op==="profile"){
      if(typeof value?.name!=="string"||typeof value.instructions!=="string")throw Error("Invalid profile");
      state.name=value.name.trim().slice(0,32)||"Pusula";
      state.instructions=value.instructions.trim().slice(0,1500);
      save(file,state);
      return snapshot();
    }
    if(op!=="send" || typeof value!=="string" || !value.trim() || value.length>12000)throw Error("Invalid message");
    if(!fs.existsSync(path.join(profile.home,"auth.json")))throw Error("Önce Codex hesabına giriş yap.");
    const env={...process.env,CODEX_HOME:profile.home};
    for(const key of ["OPENAI_API_KEY","CODEX_API_KEY","CODEX_ACCESS_TOKEN","ELECTRON_RUN_AS_NODE","GPCODE_COMPUTER_URL","GPCODE_COMPUTER_AUTHORIZATION"])delete env[key];
    require("./runtime").launchOptions(resources,env);
    const exe=path.join(resources,process.platform==="win32"?"tools/codex/bin/codex.exe":"codex/bin/codex");
    const history=state.turns.filter(t=>t.answer).slice(-6).map(t=>[t.question,t.answer]).flat().join("\n").slice(-18000);
    const prompt=["Sen "+state.name+" adlı kişisel asistansın. Dosyaları değiştirmeden çalış. Kullanıcının dilinde yanıt ver.",state.instructions,
      "Önceki konuşma:",history,"Yeni istek:",value.trim()].join("\n");
    const turn={question:value.trim(),at:Date.now()};
    state.turns=[...state.turns.slice(-39),turn];
    const cwd=folders.get(id)||path.join(root,"empty");
    if(!folders.has(id))fs.mkdirSync(cwd,{recursive:true,mode:0o700});
    const controller=new AbortController();
    const output=path.join(root,randomUUID()+".txt");
    save(file,state);
    work.set(id,controller);
    const finish=(code)=>{
      if(work.get(id)!==controller)return;
      work.delete(id);
      try {
        if(!controller.signal.aborted && code===0 && fs.statSync(output).size<1024*1024)
          turn.answer=fs.readFileSync(output,"utf8").trim().slice(0,50000);
      }catch{}
      if(!turn.answer)turn.error=controller.signal.aborted?"stopped":"failed";
      try {fs.rmSync(output,{force:true});save(file,state);} catch {console.error("Pusula sonucu kaydedilemedi.");}
    };
    try{
      const child=launch(exe,["exec","--ephemeral","--ignore-user-config","--ignore-rules","--skip-git-repo-check","--sandbox","read-only","-o",output,"-"],{
        cwd,env,windowsHide:true,stdio:["pipe","ignore","ignore"],signal:controller.signal,timeout:900000
      });
      child.on("error",err=>{if(err.name!=="AbortError")finish(-1);});
      child.once("close",finish);
      child.stdin.on("error",()=>{});
      child.stdin.end(prompt);
    }catch{finish(-1);}
    return snapshot();
  }
  return {request,stop(){for(const job of work.values())job.abort();}};
}
module.exports={assistant};
