const fs=require("node:fs/promises");
const path=require("node:path");
const {execFile}=require("node:child_process");
const run=require("node:util").promisify(execFile);
const source=/\.(?:[cm]?[jt]sx?|swift|py|cs|go|rs|dart|kt|java|vue|svelte|css|php|rb|c|cpp|h|hpp)$/i;
const skip=/^(?:\.|node_modules$|dist$|build$|vendor$|Pods$|DerivedData$|target$|coverage$|__pycache__$|out$)/;
const posix=path.posix;
function imports(text) {
  const refs=[];
  for(const m of text.matchAll(/(?:\bfrom\s*|\b(?:require|import|export)\s*\(?\s*|#include\s*|@import\s*)["']([^"'\n]+)["']|^\s*(?:from|import)\s+([.\w]+)/gm))
    refs.push(m[1]||m[2]);
  return refs;
}
function graph(files) {
  const index=new Map(),edges=[];
  for(const {name} of files) {
    const base=name.replace(/\.[^.]+$/,"");
    for(const key of new Set([name,base,base.replace(/\/index$/,"")])) index.set(key,name);
  }
  for(const {name,refs} of files) {
    const dir=posix.dirname(name), targets=new Set();
    for(let ref of refs){
      if(name.endsWith(".py"))ref=ref.replace(/^\./,"./").replace(/([\w])\./g,"$1/");
      const key=ref.startsWith(".")?posix.join(dir,ref):ref;
      const to=index.get(key)||index.get(key.replace(/\.js$/,""))||index.get(posix.join(dir,ref));
      if(to&&to!==name)targets.add(to);
    }
    for(const to of targets)edges.push([name,to]);
  }
  return edges;
}
async function projectMap(root,cache=new Map(),git="git") {
  const files=[],paths=new Set();
  let truncated=false,visited=0,bytes=0,skipped=0;
  async function walk(dir){
    if(++visited>500||files.length>=1200){truncated=true;return;}
    const entries=await fs.readdir(path.join(root,dir),{withFileTypes:true});
    for(const e of entries) {
      if(skip.test(e.name)||e.isSymbolicLink())continue;
      if(files.length>=1200||visited>500){truncated=true;return;}
      const name=posix.join(dir,e.name);
      if(e.isDirectory()){await walk(name).catch(()=>skipped++);continue;}
      if(!e.isFile()||!source.test(name))continue;
      const full=path.join(root,name);
      try{
        const st=await fs.lstat(full);
        if(!st.isFile())continue;
        const key=st.mtimeMs+":"+st.size;
        let row=cache.get(name);
        if(!row||row.key!==key) {
          let refs=[];
          if(st.size<=512000 && bytes+st.size<=24000000){
            bytes+=st.size;
            refs=imports(await fs.readFile(full,"utf8")).slice(0,300);
            cache.set(name,{key,refs});
          }else skipped++;
          row={refs};
        }
        files.push({name,refs:row.refs});paths.add(name);
      }catch{skipped++;}
    }
  }
  await walk("");
  for(const key of cache.keys())if(!paths.has(key))cache.delete(key);
  let dirty=null;
  try {
    // Porcelain v1 returns repository-relative paths even with a "." pathspec.
    const options={cwd:root,timeout:5000,windowsHide:true,maxBuffer:2000000};
    const args=["--no-optional-locks","-c","core.fsmonitor=false"];
    const {stdout:base}=await run(git,[...args,"rev-parse","--show-prefix"],options);
    const prefix=base.replace(/\r?\n$/,"");
    const {stdout}=await run(git,[...args,"status","--porcelain=v1","--no-renames","-z","--untracked-files=all","--","."],options);
    dirty=stdout.split("\0").filter(Boolean)
      .map(record=>record.slice(3))
      .filter(name=>name.startsWith(prefix))
      .map(name=>name.slice(prefix.length))
      .filter(name=>paths.has(name));
  }catch{}
  return {names:[...paths],edges:graph(files),dirty,truncated,skipped};
}
function mapService({dialog,win,resources}){
  let root,cache,busy;
  return async folder=>{
    if(typeof folder!=="string"||!path.isAbsolute(folder)||!win.isFocused()||busy)return null;
    busy=true;
    try{
      const dir=await fs.realpath(folder);
      if(dir===path.parse(dir).root)throw Error("Select a project folder");
      if(root!==dir){
        const {response}=await dialog.showMessageBox(win,{message:"GpCode · "+dir,
          detail:"Bu klasördeki kaynak dosyalarının bağlantıları cihazda incelensin mi?\nAnalyze source dependencies locally?",
          buttons:["Cancel","OK"],defaultId:0,cancelId:0});
        if(response!==1)return null;
        root=dir;cache=new Map();
      }
      return await projectMap(root,cache,process.platform==="win32"?path.join(resources,"tools/git/cmd/git.exe"):"git");
    }finally{busy=false;}
  };
}
module.exports={imports,graph,projectMap,mapService};
