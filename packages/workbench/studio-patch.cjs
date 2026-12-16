// Pinned T3 0.1.16 boundaries. Fail the build if an upstream binding moves.
function replace(source,marker,value){
  if(source.split(marker).length!==2)throw Error("GpCode studio binding changed: "+marker);
  return source.replace(marker,()=>value);
}
function terminal(source){
  const anchor="function Hr(e){let t=(0,ft.c)(161)";
  source=replace(source,anchor,"function Hr(e){const gpThread=e.threadId;let t=(0,ft.c)(161)");
  source=replace(source,"u.setSharedGrid(p.grid);","u.gpThread=gpThread;u.setSharedGrid(p.grid);");
  const write="function xr(e,t){";
  return 'import {terminal as gpTerminal} from "./gp-studio-core.js";\n'+
    replace(source,write,write+"gpTerminal(e.gpThread,t.data);");
}
function chat(source){
  const picker="const gpQuota=Z.useRef({seen:new Map()});";
  source=replace(source,picker,picker+`
    Z.useEffect(()=>gpBindPicker({env:a,id:Kr,model:Xr,select(id,model){
      const reason=Ve?.(id,model);
      if(reason)throw Error(String(reason));
      ze(id,model,{focusComposer:false});
    }}),[a,Kr,Xr,Ve,ze]);`);
  const original="...Lu({text:sn,context:nn(ud(En.value,Ut))})";
  source=replace(source,original,"...Lu({text:gpRemember(gpKey(n,f?.id),sn),context:nn(ud(En.value,Ut))})");
  const anchor="checkpointScopes:K?.checkpointScopes,children:ey})";
  source=replace(source,anchor,`checkpointScopes:K?.checkpointScopes,children:g?ey:
    (0,$.jsxs)(Z.Fragment,{children:[ey,(0,$.jsx)(GpStudio,{
      env:i,thread:oa,project:Io,cwd:Rd,current:Xr,entries:uc,messages:hu,
      issue:ka,projection:K,counts:Uu,canUndo:xc&&!Fn&&!ul&&!im&&!ys,
      undo:Z_,checkpoint:gpCheckpoint,start:z,interrupt:ee,setup:gpSetup
    },JSON.stringify([i,Io?.id]))]})})`);
  return `import {Studio as GpStudio} from "./gp-studio.js";
    import {remember as gpRemember,key as gpKey,bindPicker as gpBindPicker} from "./gp-studio-core.js";
    import {sm as gpShells,rm as gpDetail} from "./collapsible-W_gtMjcM.js";
    function gpCheckpoint(...args){return pr(...args)}
    function gpSetup(){
      const go=Pp(), threads=gpShells();
      return {threads,newId:Zs,messageId:gi,detail:gpDetail,
        navigate:(env,id)=>go({to:"/$environmentId/$threadId",params:Dt(ba(env,id))}),
        error:r=>d(Yt(r),Y)||"Request failed"};
    }
  `+source;
}
module.exports={chat,terminal};
