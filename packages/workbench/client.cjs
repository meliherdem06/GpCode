// MIT-licensed T3 Code 0.1.16 server and web client, pinned together.
// Keep all UI changes narrow and fail the build if upstream markup changes.
const fs = require("node:fs"),
  path = require("node:path");

const { attribution, links } = require("../../apps/desktop/about");
const { version: appVersion } = require("../../package.json");
function addLicenseNotices(client) {
  const file = path.join(client, "third-party-licenses.json");
  const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.entries))
    throw Error("Open source license manifest changed");
  const notices = [
    {
      name: "GpCode",
      version: appVersion,
      license: "MIT",
      files: ["LICENSE"],
      sourceUrl: links.repository,
      bundles: ["desktop"],
    },
    {
      name: "T3 Code",
      version: "0.1.16",
      license: "MIT",
      files: ["LICENSE-T3-Code"],
      sourceUrl: "https://github.com/pingdotgg/t3code/tree/v0.1.16",
      bundles: ["server", "web"],
    },
    {
      name: "OpenAI Codex",
      version: null,
      license: "Apache-2.0",
      files: ["platforms/macos/Codex-LICENSE.txt", "platforms/macos/Codex-NOTICE.txt"],
      sourceUrl: "https://github.com/openai/codex",
      bundles: ["desktop"],
    },
  ];
  for (const { files, ...notice } of notices) {
    const noticeText = files
      .map((name) => fs.readFileSync(path.resolve(__dirname, "../..", name), "utf8"))
      .join("\n\n");
    if (
      manifest.entries.some((entry) =>
        entry.kind === "custom" && entry.name === notice.name && entry.version === notice.version,
      )
    )
      throw Error("Duplicate open source license: " + notice.name);
    manifest.entries.push({ ...notice, kind: "custom", noticeText });
  }
  manifest.entries.sort((a, b) => a.name.localeCompare(b.name, "en"));
  fs.writeFileSync(file, JSON.stringify(manifest));
}
function patchClient(client) {
  const assets = path.join(client, "assets");
  const png = path.resolve(__dirname, "../../apps/desktop/mobile/gpcode.png");
  for (const file of fs.readdirSync(client))
    if (file.endsWith(".png")) fs.copyFileSync(png, path.join(client, file));
  fs.copyFileSync(
    png,
    path.join(assets, "t3-black-web-apple-touch-180-CkNIZSlO.png"),
  );
  const favicon = fs.readFileSync(png),
    header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(favicon.length, 14);
  header.writeUInt32LE(22, 18);
  fs.writeFileSync(
    path.join(client, "favicon.ico"),
    Buffer.concat([header, favicon]),
  );
  fs.copyFileSync(
    path.join(__dirname, "about-panel.css"),
    path.join(assets, "gpcode-about.css"),
  );
  fs.copyFileSync(path.join(__dirname, "snapshot.mjs"), path.join(assets, "gp-snapshot.js"));
  fs.copyFileSync(path.join(__dirname, "limit-popover.mjs"), path.join(assets, "gp-limits.js"));
  fs.copyFileSync(path.join(__dirname, "desktop.css"), path.join(assets, "gp-desktop.css"));
  fs.copyFileSync(path.join(__dirname, "i18n/messages.mjs"), path.join(assets, "gp-messages.js"));
  fs.copyFileSync(path.join(__dirname, "sidebar.mjs"), path.join(assets, "gp-sidebar.js"));
  addLicenseNotices(client);
  let frames = false,
    hooked = false,
    autoPanel = false,
    about = false,
    privacy = false;
  fs.copyFileSync(path.join(__dirname,"plugin-panel.mjs"),path.join(assets,"gp-plugins.js"));
  for (const [file,output] of [["spaces.mjs","gp-spaces.js"],["tools.mjs","gp-tools.js"],["team.mjs","gp-team.js"],["team-core.mjs","gp-team-core.js"],["questions.mjs","gp-questions.js"],["studio.mjs","gp-studio.js"],["studio-core.mjs","gp-studio-core.js"],["studio.css","gp-studio.css"]])
    fs.copyFileSync(path.join(__dirname,file),path.join(assets,output));
  let toolsPatched = false;
  let linkPatches = 0;
  for (const file of [
    "index.html",
    "manifest.webmanifest",
    ...fs
      .readdirSync(assets)
      .filter((f) => f.endsWith(".js"))
      .map((f) => "assets/" + f),
  ]) {
    const full = path.join(client, file);
    const original = fs.readFileSync(full, "utf8");
    let src = original
      .replaceAll(
        "T3 Code collects pseudonymous product usage data to improve the app. To opt out, see the",
        "Product usage analytics for the bundled workspace are disabled. For details, see the",
      )
      .replaceAll("T3 Code (Beta)", "GpCode")
      .replaceAll("T3 Code", "GpCode")
      .replaceAll("https://t3.codes/download", links.releases)
      .replaceAll("https://t3.codes/mobile", links.site + "mobile/")
      .replaceAll("https://github.com/pingdotgg/t3code/issues/new", links.issues + "/new");
    if(file.startsWith("assets/SettingsPanels-")) {
      // Our custom sidebar has its own fixed navigation.
      if (!src.includes("(0,$.jsx)(Un,{})")) throw Error("Navigation preferences changed");
      src=src.replace("(0,$.jsx)(Un,{})","null");
    }
    if(file.startsWith("assets/ConnectionsSettings-")) {
      // Keep real paired clients, tunnel controls and device approval.
      // T3 cloud, desktop-host controls and its server version don't describe GpCode.
      src=src.replace("children:[ve,ye,be,xe]","children:[be,xe]")
        .replace('on?(0,Q.jsx)(Pi,{title:d({$_hash:`32f50e2de26da758`','false?(0,Q.jsx)(Pi,{title:d({$_hash:`32f50e2de26da758`')
        .replaceAll('=()=>(0,Q.jsx)(Pi,{title:u(`network-access`)','=()=>false&&(0,Q.jsx)(Pi,{title:u(`network-access`)');
    }
    if(file.startsWith("assets/_chat.settings.diagnostics-") && file.endsWith(".js")) {
      const monitor="(0,J.jsx)(vt,{environmentId:n},r)";
      if(!src.includes(monitor))throw Error("Monitor panel changed");
      src=src.replace(monitor,"null");
    }
    if (file.startsWith("assets/_chat.settings.tools-")) {
      const marker = "Z.jsxs)(q,{children:[V,H,C.dialog]";
      if (src.split(marker).length !== 2) throw Error("Tools settings layout changed");
      src = 'import {PluginPanel as GpPlugins} from "./gp-plugins.js";\n' +
        src.replace(marker, "Z.jsxs)(q,{children:[(0,Z.jsx)(GpPlugins,{}),V,H,C.dialog]");
      src=src.replace("q,{children:(0,Z.jsx)(xe,{id:`mcp-servers`,title:n,children:null})}", "q,{children:(0,Z.jsx)(GpPlugins,{noEnvironment:true})}");
      toolsPatched = true;
    }
    if (file.startsWith("assets/diffRendering-") && file.endsWith(".js")) {
      const fallback = "language:L.pipe(W(M(`en`)))";
      if (!src.includes(fallback)) throw Error("Language default changed");
      src = src.replace(fallback, "language:L.pipe(W(M(`system`)))");
      const preferred = "window.desktopBridge?.getPreferredSystemLanguages()";
      if (!src.includes(preferred)) throw Error("System language resolver changed");
      src = src.replace(preferred, "window.gpWorkspace?.getPreferredSystemLanguages?.()??" + preferred);
    }
    if (file.startsWith("assets/diffRendering-") ||
        file.startsWith("assets/AddProviderInstanceDialog-")) {
      src = patchExternalLinks(src, file.startsWith("assets/diffRendering-"));
      linkPatches++;
    }
    if (file.startsWith("assets/McpServerIcon-")) {
      // Keep the MCP callback form and copy button usable if the OS refuses.
      const click = "onClick:()=>void s().shell.openExternal(L)";
      if (src.split(click).length !== 2) throw Error("MCP browser flow changed");
      src = src.replace(click,
        'type:"button",onClick:async()=>{const attempt=O.current;try{await s().shell.openExternal(L)}catch{if(attempt===O.current)S({phase:"failed",url:L,message:document.documentElement.lang==="tr"?"Tarayıcı açılamadı. Bağlantıyı kopyalayıp tarayıcınıza yapıştırın.":"Copy the link and open it in your browser."})}}');
      src = src.replace("Approve access in your browser. It then opens a page that may not load: copy that page's address and paste it here.",
        "Only this MCP tool requires this permission. Your agent account is separate. Approve access in your browser, then paste the final address here even if the page does not load.");
      linkPatches++;
    }
    if (src.includes("https://t3.codes/privacy-policy")) {
      src = src.replaceAll("https://t3.codes/privacy-policy", links.privacy);
      privacy = true;
    }
    if (file.startsWith("assets/IntegrationsSettings-")) {
      // Only remove the browser settings gate. A partial desktopBridge
      // would break bootstrap, policy and SSH in unrelated routes.
      const gate = "n=_(),r=!fe,i;e[0]===n";
      if (src.split(gate).length !== 2) throw Error("Browser settings gate changed");
      src = src.replace(gate, "n=_(),r=!fe&&!window.gpWorkspace?.captureArea,i;e[0]===n");
    }
    if (file.startsWith("assets/_chat.settings.snap-shot-")) {
      const marker = "export{vt as component}";
      if (!src.includes(marker)) throw Error("Snapshot route changed");
      src = src.replace(marker,
        'import {GpSnapshot} from "./gp-snapshot.js";const gpRoute=window.gpWorkspace?.captureArea&&!window.desktopBridge?GpSnapshot:vt;export{gpRoute as component}');
    }
    if (file.startsWith("assets/_chat.settings.about-")) {
      if (
        !original.includes('import{t as e}from"./SettingsPanels-') ||
        !original.includes("export{t as component}")
      )
        throw Error("Settings About route changed");
      src = fs.readFileSync(path.join(__dirname, "about-panel.mjs"), "utf8");
      about = true;
    }
    if (file.startsWith("assets/_chat.usage-")) {
      if (!src.includes("jsx)(xe,{selectedEnvironmentIds:P,hiddenProviders:L,now:T}") ||
          !src.includes("function _r(){try{return ce(mr,hr)") || !src.includes("function vr(e){try{o(mr,e,hr)"))
        throw Error("Usage page bindings changed");
      src += "\nexport {xe as Limits, _r as preferences, vr as savePreferences};";
    }
    if (file.startsWith("assets/main-")) {
      // Reuse the upstream one-line row, including its keyboard and drag handlers.
      const row = "renamingTitle:x,thread:S,variant:C,variantAction:w}=e,T,E;";
      if (src.split(row).length !== 2) throw Error("Sidebar row variant changed");
      src = src.replace(row, row.replace("variant:C", "variant:gpVariant") +
        'const C=e.section==="pinned"&&gpVariant==="card"?"folder":gpVariant;');
      const header = "(0,Q.jsx)(lj,{hasProjects:c.length>0,projectScope:qo";
      const chrome = "children:[Ko,(0,Q.jsx)(L_,{ref:st";
      if (src.split(header).length !== 2 || src.split(chrome).length !== 2 ||
          !src.includes("onOpenAddProject:Et}")) throw Error("Desktop sidebar bindings changed");
      src = 'import {SidebarHeader as GpSidebarHeader} from "./gp-sidebar.js";\n' + src
        .replace(header, "(0,Q.jsx)(GpSidebarHeader,{NativeSearch:lj,addProject:Et,projectCount:c.length,hasProjects:c.length>0,projectScope:qo")
        .replace(chrome, 'children:[(0,Q.jsx)("div",{className:"gp-original-chrome",children:Ko}),(0,Q.jsx)(L_,{ref:st');
      // Translate only the untouched title of a blank conversation, without
      // writing translations into the shared history.
      src = 'import {blankTitle as gpBlankTitle} from "./gp-messages.js";\n' + src
        .replace("children:[r.title,ve]", "children:[gpBlankTitle(r),ve]")
        .replace("children:[S.title,B?", "children:[gpBlankTitle(S),B?");
      const button = '(0,Q.jsx)(aj,{icon:(0,Q.jsx)(Vv,{}),label:r({$_hash:`883cb1fd1467ce6f`,$_tree:`Usage`}),onClick:b})';
      if (src.split(button).length !== 2) throw Error("Sidebar usage button changed");
      src = 'import {LimitPopover} from "./gp-limits.js";\n' + src.replace(button,
        button.replace("aj,{icon:", "LimitPopover,{Item:aj,icon:").replace("onClick:b", "navigate:b"));

      // Tools also hosts local plugins independent of the upstream MCP gateway.
      const nav='function DF(e,t){return kF[`${+!!e}${+!!t}`]}';
      if(!src.includes(nav)) throw Error("Settings navigation changed");
      const hiddenIds=["navigation-entries","update-track","cli-command","t3-connect","network-access","publish-agent-activity","wsl-backend","tailscale-https"];
      const visible='e=>!["/settings/labs","/settings/secrets"].includes(e.to)&&!'+JSON.stringify(hiddenIds)+'.includes(e.id)';
      if(!src.includes("RF=new Map(LF.map")||!src.includes("function YF(e){return LF.filter")) throw Error("Settings search changed");
      src=src.replace(nav,'function DF(){return kF["01"]}')
        .replace('paths:t.paths.filter(t=>!e.has(t))','paths:t.paths.filter(t=>t!=="/settings/labs"&&!e.has(t))')
        .replace("RF=new Map(LF.map","gpSearch=LF.filter("+visible+"),RF=new Map(LF.map")
        .replace("function YF(e){return LF.filter","function YF(e){return gpSearch.filter")
        .replace("function QF(e,t=LF,","function QF(e,t=gpSearch,")
        .replace('[`/settings/beta`,`/settings/labs`]','[`/settings/beta`,`/settings/about`],[`/settings/labs`,`/settings/general`],[`/settings/secrets`,`/settings/general`]')
        .replace('"/settings/tools":J(`Tools`)','"/settings/tools":J(`Eklentiler`)')
        .replace('{id:`mcp-servers`,title:J(`MCP servers`)','{id:`gp-plugins`,title:J(`Eklentiler`),to:`/settings/tools`,searchTerms:[J(`plugins codex claude mcp`)]},{id:`mcp-servers`,title:J(`MCP servers`)')
        .replace(/\{id:`(?:boring-sidebar|boring-sidebar-multiline|guest-links|secret-providers|secret-providers-add)`,[^{}]*?\},/g,"")
        .replace('J(`Resource monitor`),J(`Host & collection`),J(`Resource timeline`),J(`Live process tree`),',"");
      // Keep the settings search labels aligned with the new panel.
      src = src.replace('"/settings/about":J(`About`)', '"/settings/about":J(`Hakkında`)');
      for (const [id, oldTitle, title] of [
        ["app-version", "Version", "Sürüm"],
        ["mobile-app", "Mobile app", "Mobil erişim"],
        ["welcome-page", "Welcome page", "Başlangıç"],
        ["privacy-policy", "Privacy policy", "Gizlilik politikası"],
        ["open-source-licenses", "Open source licenses", "Açık kaynak lisansları"],
      ]) {
        const entry = `id:\`${id}\`,title:J(\`${oldTitle}\`)`;
        if (!src.includes(entry)) throw Error("Settings search entry changed: " + id);
        src = src.replace(entry, `id:\`${id}\`,title:J(\`${title}\`)`);
      }
      src = src.replace(
        'r=(0,Q.jsx)(K_,{"aria-label":`T3`,className:`h-[1cap] w-auto shrink-0`})',
        "r=(0,Q.jsx)(`img`,{src:`/apple-touch-icon.png`,alt:``,width:28,height:28,style:{width:28,height:28},className:`shrink-0`})",
      );
    }
    if (file.startsWith("assets/ServerUpdateAction-"))
      src = src.replace(
        "(0,Z.jsx)(u4,{className:`h-3 w-auto shrink-0 text-foreground`",
        "(0,Z.jsx)(`img`,{src:`/apple-touch-icon.png`,width:24,height:24,style:{width:24,height:24},className:`shrink-0`",
      );
    if (
      file.startsWith("assets/main-") ||
      file.startsWith("assets/ServerUpdateAction-")
    )
      src = src.replaceAll("children:`Code`", "children:`GpCode`");
    if (file === "index.html")
      src = src.replace(
        "<head>",
        `<head><link rel="stylesheet" href="/assets/gp-studio.css"><link rel="stylesheet" href="/assets/gp-desktop.css"><link rel="stylesheet" href="/assets/gpcode-about.css"><script>
 try{const k="t3code:client-settings:v1",s=JSON.parse(localStorage.getItem(k)||"{}");
 if(s.boringSidebarEnabled===undefined)s.boringSidebarEnabled=true;
 if(s.onboardingCompletedAt===undefined)s.onboardingCompletedAt=new Date().toISOString();
 if(s.browserAutoShowFloatingPreview===undefined)s.browserAutoShowFloatingPreview=false;
 localStorage.setItem(k,JSON.stringify(s))}catch{}
 </script>`,
      );
    if(file.startsWith("assets/ThreadTerminalDrawer-")) src=require("./studio-patch.cjs").terminal(src);
    if (file.startsWith("assets/ChatView-")) {
      src = require("./questions.cjs").questions(require("./studio-patch.cjs").chat(require("./quota.cjs").patchQuota(src)));
      // useRightPanelActions, in the pinned upstream client. Reuse the normal
      // command, only for local Xcode workspaces, once per thread per launch.
      const anchor = "ne=t[30];let re=oi(ne),G;";
      if (
        src.split(anchor).length !== 2 ||
        !src.includes("dl.getState().open(n,`device`)")
      )
        throw Error("Right panel API changed");
      src = src.replace(
        anchor,
        anchor +
          `
      Z.useEffect(()=>{
        if(!(window.gpWorkspace?.isAppleProject||window.gpWorkspace?.isAndroidProject)||!n||!C||u||g||i||!o?.enableDeviceSupport||!o.deviceOnboardingCompleted)return;
        const key="gp-device:"+yc(n);
        if(sessionStorage.getItem(key))return;
        let cancel=false;
        (window.gpWorkspace.isAppleProject||window.gpWorkspace.isAndroidProject)(C).then(ok=>{
          if(cancel||!ok||sessionStorage.getItem(key))return;
          sessionStorage.setItem(key,"1");
          re();
        }).catch(()=>{});
        return ()=>{cancel=true};
      },[n,C,u,g,i,o,re]);
      `,
      );
      autoPanel = true;
    }
    if (file.startsWith("assets/DeviceStreamView-")) {
      const anchor = "let mt;t[153]!==k",
        guard = "let ht;t[161]!==de";
      if (
        !src.includes(anchor) ||
        !src.includes(guard) ||
        !src.includes("status:O,detail:k")
      )
        throw Error("Device stream API changed");
      src = src
        .replace(
          anchor,
          `
      const [gpFrame,gpShow]=Y.useState(null);
      const gpFallback=e.visible&&b&&new URL(b.httpBase,location.href).origin===location.origin&&e.hostId==="local"&&e.platform==="ios"&&O!=="streaming"&&window.gpWorkspace?.simulatorFrame;
      Y.useEffect(()=>{
        gpShow(null);
        if(!gpFallback)return;
        let done=false,timer;
        const next=async()=>{
          let url=null;
          if(!document.hidden)try{url=await gpFallback(e.deviceId)}catch{}
          if(done)return;
          gpShow(url?{id:e.deviceId,url}:null);
          timer=setTimeout(next,url?300:1500);
        };
        timer=setTimeout(next,6000);
        return ()=>{done=true;clearTimeout(timer)};
      },[gpFallback,e.deviceId]);
      ` + anchor,
        )
        .replace(
          guard,
          `
      if(gpFallback&&gpFrame?.id===e.deviceId){
        mt=(0,X.jsx)("img",{"data-gp-frame":"simctl",src:gpFrame.url,alt:"iPhone Simulator",draggable:false,style:{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"}});
      }
      ` + guard,
        );
      frames = true;
    }
    if (file.startsWith("assets/DevicePanel-")) {
      // Hooks belong before the React compiler's memoized block. Use the same
      // selection handler as Start/Open, so the session is scoped to this thread.
      const anchor = "let X=Y,ye,Se,Ce,Te,Ee,De,Oe;";
      const ready = "let O=E,M;t[62]";
      if (
        !src.includes(anchor) ||
        !src.includes(ready) ||
        !src.includes("Tt(e)===t")
      )
        throw Error("DevicePanel değişti");
      src = src
        .replace(
          anchor,
          anchor +
            `
 const gpSelect=Z.useRef(null),gpAttempt=Z.useRef(null),gpList=Z.useRef(null);
 gpList.current=p;
 const gpPlatform=window.gpWorkspace?.isAndroidProject?"android":"ios";
 const gpEmpty=!a.devices.some(x=>x.platform===gpPlatform&&!x.physical);
 Z.useEffect(()=>{
 if(!(window.gpWorkspace?.isAppleProject||window.gpWorkspace?.isAndroidProject)||!e.visible||!o||q||!a.onboardingCompleted||e.surface.target||!gpEmpty)return;
 const timers=[12000,35000,75000,135000,210000].map(ms=>setTimeout(()=>{
 void gpList.current({environmentId:n,input:{}});
 },ms));
 return ()=>timers.forEach(clearTimeout);
 },[n,e.visible,o,q,a.onboardingCompleted,e.surface.target,gpEmpty]);
 Z.useEffect(()=>{
 if(!e.visible||!o||q||!a.onboardingCompleted||e.surface.target||C||w||!gpSelect.current)return;
 const key=b+":"+e.surface.id;
 if(gpAttempt.current?.key===key||a.sessions.some(x=>x.threadId===r)||a.bootingDevices?.some(x=>x.threadId===r))return;
 const phone=(${require("./devices").selectVirtual.toString()})(a.devices,a.hosts,gpPlatform);
 if(!phone)return;
 gpAttempt.current={key,phone,tries:0};void gpSelect.current(Tt(phone));
 },[a,b,r,e.visible,e.surface,o,q,C,w]);
 const gpKey=b+":"+e.surface.id;
 const gpCanRetry=e.visible&&o&&!q&&a.onboardingCompleted&&!e.surface.target&&!C&&!!w&&!a.sessions.some(x=>x.threadId===r);
 const gpDevices=Z.useRef(null);gpDevices.current=a.devices;
 Z.useEffect(()=>{
 const last=gpAttempt.current;
 if(!gpCanRetry||last?.key!==gpKey||last.tries>=2)return;
 let closed=false;
 const timer=setTimeout(async()=>{
   const phone=last.phone;
   if(closed||!gpDevices.current.some(x=>Tt(x)===Tt(phone)&&!x.physical))return;
   if(last.tries===0&&phone.hostId==="local"){
     try{await window.gpWorkspace?.recoverSimulator?.(phone.id)}catch{}
   }
   if(closed||gpAttempt.current!==last)return;
   last.tries++;
   await gpList.current({environmentId:n,input:{}}).catch(()=>{});
   if(!closed&&gpAttempt.current===last)void gpSelect.current(Tt(phone));
 },last.tries?10000:3000);
 return ()=>{closed=true;clearTimeout(timer)};
 },[gpCanRetry,gpKey,n,w]);
 `,
        )
        .replace(ready, "let O=E,M;gpSelect.current=O;t[62]");
      hooked = true;
    }
    if (file.endsWith(".js")) src = require("./branding.cjs").brand(src);
    // Provider diagnostics also arrive at runtime from the bundled server.
    // Only transform display fields, never a chat message or a user file.
    if (file.startsWith("assets/AddProviderInstanceDialog-")) {
      if (!src.includes("detail:e.message??")) throw Error("Provider settings changed");
      src = 'import {providerMessage as gpProviderMessage} from "./gp-messages.js";\n' +
        src.replaceAll("detail:e.message??", "detail:gpProviderMessage(e.message)??");
    }
    if (file.startsWith("assets/UsageAccessDialog-") || file.startsWith("assets/ProviderModelPicker-")) {
      src = 'import {providerMessage as gpProviderMessage} from "./gp-messages.js";\n' + src;
    }
    if (file.startsWith("assets/UsageAccessDialog-")) {
      src = src.replaceAll("e.unavailable.message??", "gpProviderMessage(e.unavailable.message)??")
        .replace("):n.message??null", "):gpProviderMessage(n.message)??null");
    }
    if (file.startsWith("assets/ProviderModelPicker-")) {
      const diagnostic = "return e.compatibilityAdvisory.message;if(e.message)return e.message;";
      if (!src.includes(diagnostic)) throw Error("Provider diagnostics changed");
      src = src.replace(diagnostic,
        'return e.compatibilityAdvisory.message.replaceAll("T3 Code","GpCode");if(e.message)return gpProviderMessage(e.message).replaceAll("T3 Code","GpCode");');
    }
    if (file.startsWith("assets/welcome-"))
      src = src.replaceAll("compatibilityAdvisory?.message??", 'compatibilityAdvisory?.message?.replaceAll("T3 Code","GpCode")??');
    if (src !== original) fs.writeFileSync(full, src);
  }
  if (linkPatches !== 3) throw Error("Missing sign-in browser integration");
  if (!frames || !autoPanel || !hooked) throw Error("DevicePanel bulunamadı");
  if (!toolsPatched) throw Error("Missing plugin panel");
  if (!about || !privacy) throw Error("GpCode About integration is missing");
  require("./i18n/install.cjs").installTurkish(assets);
  const info = { attribution, links, version: appVersion };
  fs.writeFileSync(
    path.join(assets, "gpcode-about-info.js"),
    `export const { attribution, links, version } = ${JSON.stringify(info)};\n`,
  );
}
// Keep the web fallback for browser-only clients. Electron denies blank
// popups, so use its preload directly after the provider accepts consent.
function patchExternalLinks(source, localApi) {
  const marker = localApi
    ? "openExternal:async e=>{if(window.desktopBridge)"
    : "!window.desktopBridge?window.open(``,`_blank`):null";
  if (source.split(marker).length !== 2)
    throw Error("Workbench browser sign-in flow changed");
  return source.replace(marker, localApi
    ? 'openExternal:async e=>{if(window.gpWorkspace?.openExternal){if(!await window.gpWorkspace.openExternal(e))throw Error("Unable to open link.");return}if(window.desktopBridge)'
    : "!window.gpWorkspace?.openExternal&&" + marker);
}
module.exports = {patchClient, patchExternalLinks};
