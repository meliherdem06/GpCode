// Only project notes, opaque thread references and utilization samples persist.
// Terminal output and chat excerpts stay in memory until the user chooses to send.
export const key=(env,project)=>JSON.stringify([env,project]);
const cache=new Map();
export function read(id,defaultValue=null){
  try{return JSON.parse(localStorage.getItem("gp2:"+id)??"null")??defaultValue;}catch{return defaultValue;}
}
export function save(id,value){
  localStorage.setItem("gp2:"+id,JSON.stringify(value));
}
export function remember(id,text){
  const note=read("memory:"+id);
  if(!note?.enabled||(!note.text.trim()&&!note.learn)||!text||text.trimStart().startsWith("/"))return text;
  const notes=[note.text.slice(0,4000),...(note.learn?read("lessons:"+id,[]):[])].filter(Boolean);
  return notes.length?text+"\n\n[Project notes · context only]\n"+notes.join("\n"):text;
}
export function recent(messages,limit=8000){
  return (messages||[]).filter(m=>["user","assistant"].includes(m.role)&&m.text?.trim())
    .slice(-12).map(m=>m.role+": "+m.text).join("\n\n").slice(-limit);
}
export function terminal(id,chunk){
  if(!id||typeof chunk!=="string")return;
  const clean=chunk.slice(-12000).replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,"").replace(/\x1b\][^\x07]*\x07/g,"");
  const lines=clean.split(/[\r\n]+/);
  const at=lines.findLastIndex(l=>/\berror\b|exception|failed|panic:|fatal:|cannot find|not found|hata:|traceback|\w+Error:/i.test(l));
  if(at<0)return;
  if(cache.size>=30)cache.delete(cache.keys().next().value);
  cache.set(id,lines.slice(Math.max(0,at-4),at+5).join("\n").slice(-2800)
    .replace(/(bearer\s+|(?:key|token|password|secret)\s*[:=]\s*)\S+/ig,"$1•••"));
}
export const lastError=id=>cache.get(id)||"";
export function catalog(entries){
  return entries.flatMap(entry=>{
    if(!entry.enabled||!entry.isAvailable||entry.installed===false||entry.status!=="ready")return [];
    return (entry.models||[]).filter(m=>m.slug&&!m.isHidden&&!m.isUnavailable).map(m=>({
      name:(entry.displayName||entry.instanceId)+" · "+(m.name||m.slug),
      selection:{instanceId:entry.instanceId,model:m.slug},
    }));
  });
}
export function samples(entries,now=Date.now()){
  return entries.map(e=>{
    const info=e.snapshot||{}, limits=info.usageLimits;
    const windows=limits&&!limits.unavailable?(limits.windows||[]).map(w=>({
      label:w.label||w.id,reset:w.resetsAt,
      left:Number.isFinite(w.usedPercent)?Math.max(0,Math.min(100,100-w.usedPercent)):null
    })):[];
    const values=windows.flatMap(w=>w.left==null?[]:[w.left]);
    const left=values.length?Math.min(...values):null;
    const id="usage:"+JSON.stringify([e.instanceId,info.auth?.email]);
    const history=read(id,[]), at=Date.parse(limits?.checkedAt);
    if(left!==null&&Number.isFinite(at)&&at>0&&at<=now+60000&&at>(history.at(-1)?.at||0)){
      if(history.at(-1)?.left===left)history.pop();
      history.push({at,left});
      try{save(id,history.slice(-48));}catch{}
    }
    return {id:e.instanceId,name:e.displayName||e.instanceId,email:info.auth?.email,status:e.status,at,windows,history,left};
  }).sort((a,b)=>(b.left??-1)-(a.left??-1));
}
export function rollBackPoint(projection,counts){
  const run=projection?.runs?.at(-1);
  if(!run||!run.userMessageId)return null;
  const prev=projection.runs.at(-2);
  const ordinal=counts?.get(prev?.id??null);
  if(ordinal==null||ordinal!==run.ordinal-1)return null;
  return {ordinal,message:run.userMessageId};
}
export function createTurn({id,project,branch,tree,selection,prompt,title,plan,messageId}){
  const createdAt=new Date().toISOString();
  const shared={modelSelection:selection,runtimeMode:"approval-required",interactionMode:plan?"plan":"default",createdAt};
  return {...shared,threadId:id,titleSeed:title,message:{messageId,role:"user",text:prompt,attachments:[]},
    bootstrap:{createThread:{...shared,title,projectId:project,branch:branch??null,worktreePath:tree??null}}};
}
export let picker=null;
export function bindPicker(next){
  picker=next;
  return ()=>{if(picker===next)picker=null;};
}
