import { i as toModule } from "./rolldown-runtime-9C0vUP4u.js";
import { Rz as loadReact } from "./diffRendering-C4CKImKg.js";
const {createElement:h,useState,useRef,useEffect}=toModule(loadReact(),1);
export function Pusula({tr,icon}){
  const t=(a,b)=>tr?a:b;
  const api=window.gpWorkspace.assistant;
  const dialog=useRef(),scroll=useRef(),active=useRef("");
  const [profiles,setProfiles]=useState([]),[state,setState]=useState(null),[draft,setDraft]=useState("");
  const [error,setError]=useState(""),[editing,edit]=useState(false),[pending,setPending]=useState(false);
  const [opened,setOpened]=useState(false),[ready,setReady]=useState(false);
  function fail(e){setError(String(e.message||e).split("Error: ").pop().slice(0,240));}
  async function act(op,value){
    const id=active.current;
    setPending(true);
    setError("");
    try{
      const data=await api(op,id,value);
      if(id!==active.current)return;
      setState(data);
      if(op==="send")setDraft("");
      if(op==="profile")edit(false);
    }catch(e){fail(e);}finally{setPending(false);}
  }
  function select(id){
    active.current=id;setState(null);edit(false);setDraft("");
    if(id)void act("state");
  }
  async function open(){
    dialog.current.showModal();setOpened(true);setReady(false);setError("");
    try{
      const next=await api("profiles");setProfiles(next);
      if(next.some(p=>p.id===active.current))await act("state");
      else select(next[0]?.id||"");
    }catch(e){fail(e);}finally{setReady(true);}
  }
  useEffect(()=>{
    if(!state?.busy)return;
    const id=active.current;
    let stopped=false;
    const timer=setInterval(async()=>{
      try{
        const data=await api("state",id);
        if(!stopped && !data.busy)setState(data);
      }catch(e){clearInterval(timer);if(!stopped)fail(e);}
    },1400);
    return ()=>{stopped=true;clearInterval(timer);};
  },[state?.busy,state?.turns.length]);
  useEffect(()=>{if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight;},[state,opened,editing]);
  const button=(label,action,disabled=false)=>h("button",{type:"button",onClick:action,disabled},label);
  const busy=pending||state?.busy;
  return h("div",null,
    h("button",{type:"button",className:"gp-nav-row",onClick:open},icon,h("span",null,state?.name||"Pusula"),state?.busy&&h("small",null," •••")),
    h("dialog",{ref:dialog,className:"gp-pusula",onClose:()=>setOpened(false),"aria-label":"Pusula"},
      h("header",null,icon,h("strong",null,state?.name||"Pusula"),
        profiles.length>0&&h("select",{"aria-label":t("Codex hesabı","Codex account"),disabled:pending,value:active.current,onChange:e=>select(e.target.value)},
          ...profiles.map(p=>h("option",{key:p.id,value:p.id},p.label))),
        state&&button(editing?t("Geri","Back"):t("Kişiselleştir","Customize"),()=>edit(!editing),busy),
        button(t("Kapat","Close"),()=>dialog.current.close())),
      error&&h("p",{role:"alert"},error),
      ready&&!profiles.length&&h("p",null,t("Sağlayıcılar’dan Codex hesabı ekle.","Add a Codex account under Providers.")),
      state&&(editing?h("form",{onSubmit:e=>{
        e.preventDefault();const f=new FormData(e.currentTarget);
        void act("profile",{name:f.get("name"),instructions:f.get("instructions")});
      }},
        h("label",null,t("Asistan adı","Assistant name"),h("input",{name:"name",maxLength:32,defaultValue:state.name})),
        h("label",null,t("Her görev için talimatların","Instructions for every task"),h("textarea",{name:"instructions",rows:5,maxLength:1500,defaultValue:state.instructions})),
        h("footer",null,button(t("Geçmişi temizle","Clear history"),()=>{if(confirm(t("Bu hesabın Pusula geçmişi silinsin mi?","Clear this account’s Pusula history?")))void act("clear");},busy),
        h("button",{disabled:busy},t("Kaydet","Save")))):
      h("div",{className:"gp-pusula-body"},
        h("main",{ref:scroll,"aria-live":"polite"},
          !state.turns.length&&h("section",null,h("h2",null,t("Neye yardımcı olayım?","What can I help with?")),
            h("p",null,t("Codex planını kullanır. Geçmiş bu cihazda tutulur. Paneli kapatsan da GpCode açıkken görev sürer.","Uses your Codex plan. History stays on this device. Tasks continue while GpCode is running.")),
            ...[t("Bugün için bir plan hazırla","Plan my day"),t("Bu projenin yapısını açıkla","Explain this project"),t("Notlarımdan görev listesi çıkar","Turn my notes into tasks")].map(s=>h("button",{key:s,onClick:()=>setDraft(s)},s))),
          ...state.turns.map((turn,i)=>h("article",{key:i},h("div",null,turn.question),h("p",null,
            turn.answer||(turn.error==="failed"?t("Görev tamamlanamadı. Codex oturumunu ve limitlerini kontrol et.","Task failed. Check Codex login and limits."):
            i===state.turns.length-1&&state.busy?t("Çalışıyor…","Working…"):t("Durduruldu","Stopped")))))),
        h("form",{onSubmit:e=>{e.preventDefault();if(!busy&&draft.trim())void act("send",draft);}},
          h("textarea",{rows:3,maxLength:12000,placeholder:t("Pusula’ya yaz…","Ask Pusula…"),value:draft,onChange:e=>setDraft(e.target.value)}),
          h("footer",null,button(state.folder||t("Klasör seç","Select folder"),()=>act("folder"),busy),
            state.folder&&button("×",()=>act("unset"),busy),h("small",null,t("Salt okunur","Read only")),
            state.busy?button(t("Durdur","Stop"),()=>act("stop"),pending):h("button",{type:"submit",disabled:pending||!draft.trim()},t("Gönder","Send"))))))));
}
