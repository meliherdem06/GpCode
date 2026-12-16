const {ipcRenderer}=require("electron");
window.addEventListener("DOMContentLoaded",()=>{
  document.body.id=location.hash.slice(1);
  document.querySelector("button").onclick=()=>ipcRenderer.send("gp:control-stop");
  const cursor=document.querySelector("aside");
  ipcRenderer.on("gp:control-effect",(_,data)=>{
    document.querySelector("span").textContent=data.label;
    const moving=Number.isFinite(data.x)&&Number.isFinite(data.y);
    cursor.hidden=!moving;
    if(moving){
      cursor.style.transform="translate("+data.x+"px,"+data.y+"px)";
      cursor.style.opacity="1";
      const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
      if(!reduce){
        cursor.animate([{opacity:1,offset:0.6},{opacity:0}],{duration:1500,fill:"forwards"});
        document.querySelector("i").animate([{transform:"scale(.25)",opacity:1},{transform:"scale(1.6)",opacity:0}],{delay:220,duration:650});
      }
    }
  });
});
