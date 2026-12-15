// MIT-licensed T3 Code 0.1.16 server and web client, pinned together.
// Keep all UI changes narrow and fail the build if upstream markup changes.
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { execFileSync: exec } = require("node:child_process");
const { attribution, links } = require("../about");
const { version: appVersion } = require("../package.json");
const cache = path.resolve(__dirname, "../.native");
function verify(file, algorithm, expected) {
  const digest = crypto
    .createHash(algorithm)
    .update(fs.readFileSync(file))
    .digest(algorithm === "sha256" ? "hex" : "base64");
  if (digest !== expected) throw Error("Paket doğrulanamadı: " + file);
}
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
      files: ["mac/Codex-LICENSE.txt", "mac/Codex-NOTICE.txt"],
      sourceUrl: "https://github.com/openai/codex",
      bundles: ["desktop"],
    },
  ];
  for (const { files, ...notice } of notices) {
    const noticeText = files
      .map((name) => fs.readFileSync(path.resolve(__dirname, "..", name), "utf8"))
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
  const png = path.resolve(__dirname, "../mobile/gpcode.png");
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
  addLicenseNotices(client);
  let frames = false,
    hooked = false,
    autoPanel = false,
    about = false,
    privacy = false;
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
    if (src.includes("https://t3.codes/privacy-policy")) {
      src = src.replaceAll("https://t3.codes/privacy-policy", links.privacy);
      privacy = true;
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
    if (file.startsWith("assets/main-")) {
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
        `<head><link rel="stylesheet" href="/assets/gpcode-about.css"><script>
 try{const k="t3code:client-settings:v1",s=JSON.parse(localStorage.getItem(k)||"{}");
 if(s.onboardingCompletedAt===undefined)s.onboardingCompletedAt=new Date().toISOString();
 if(s.browserAutoShowFloatingPreview===undefined)s.browserAutoShowFloatingPreview=false;
 localStorage.setItem(k,JSON.stringify(s))}catch{}
 </script>`,
      );
    if (file.startsWith("assets/ChatView-")) {
      src = require("./quota.cjs").patchQuota(src);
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
        if(!window.gpWorkspace||!n||!C||u||g||i||!o?.enableDeviceSupport||!o.deviceOnboardingCompleted)return;
        const key="gp-device:"+yc(n);
        if(sessionStorage.getItem(key))return;
        let cancel=false;
        window.gpWorkspace.isAppleProject(C).then(ok=>{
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
 const gpEmpty=!a.devices.some(x=>x.platform==="ios"&&!x.physical);
 Z.useEffect(()=>{
 if(!window.gpWorkspace||!e.visible||!o||q||!a.onboardingCompleted||e.surface.target||!gpEmpty)return;
 const timers=[12000,35000,75000,135000,210000].map(ms=>setTimeout(()=>{
 void gpList.current({environmentId:n,input:{}});
 },ms));
 return ()=>timers.forEach(clearTimeout);
 },[n,e.visible,o,q,a.onboardingCompleted,e.surface.target,gpEmpty]);
 Z.useEffect(()=>{
 if(!e.visible||!o||q||!a.onboardingCompleted||e.surface.target||C||w||!gpSelect.current)return;
 const key=b+":"+e.surface.id;
 if(gpAttempt.current?.key===key||a.sessions.some(x=>x.threadId===r)||a.bootingDevices?.some(x=>x.threadId===r))return;
 const ios=a.devices.filter(d=>d.platform==="ios"&&!d.physical&&d.supported!==false&&a.hosts.some(h=>h.id===d.hostId&&h.kind==="local"));
 const phone=ios.find(d=>d.booted&&/iphone/i.test(d.name))||ios.find(d=>d.booted)||ios.find(d=>/iphone/i.test(d.name))||ios[0];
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
    if (file.startsWith("assets/ProviderModelPicker-")) {
      const diagnostic = "return e.compatibilityAdvisory.message;if(e.message)return e.message;";
      if (!src.includes(diagnostic)) throw Error("Provider diagnostics changed");
      src = src.replace(diagnostic,
        'return e.compatibilityAdvisory.message.replaceAll("T3 Code","GpCode");if(e.message)return e.message.replaceAll("T3 Code","GpCode");');
    }
    if (file.startsWith("assets/welcome-"))
      src = src.replaceAll("compatibilityAdvisory?.message??", 'compatibilityAdvisory?.message?.replaceAll("T3 Code","GpCode")??');
    if (src !== original) fs.writeFileSync(full, src);
  }
  if (!frames || !autoPanel || !hooked) throw Error("DevicePanel bulunamadı");
  if (!about || !privacy) throw Error("GpCode About integration is missing");
  const info = { attribution, links, version: appVersion };
  fs.writeFileSync(
    path.join(assets, "gpcode-about-info.js"),
    `export const { attribution, links, version } = ${JSON.stringify(info)};\n`,
  );
}
function bundle(resources, arch) {
  fs.mkdirSync(cache, { recursive: true });
  const pkg = arch === "arm64" ? "node-bin-darwin-arm64" : "node-darwin-x64";
  const node = path.join(cache, pkg + "-24.22.3.tgz");
  if (!fs.existsSync(node))
    exec("npm", ["pack", "--silent", "--ignore-scripts", pkg + "@24.22.3"], {
      cwd: cache,
    });
  verify(
    node,
    "sha512",
    arch === "arm64"
      ? "tjsyoDGM6Y6egt+h/tWxm53rQpAjCqiIDce/3YxdEgAQXlZDiO3uqVAT7G8f4k6lMVrso5+bh5PQ1phZFzuPZA=="
      : "nJFvm006dr8PGP/UuwG5wE0BLfbE+MapoxoKCVHIW2varV4N1SJ9S8lbxjaqwjQFUx0DJM5itZUxKjRUgO9lVA==",
  );
  const runtime = path.join(resources, "runtime");
  fs.mkdirSync(runtime, { recursive: true });
  exec("tar", [
    "-xzf",
    node,
    "-C",
    runtime,
    "--strip-components",
    "1",
    "package/LICENSE",
    "package/bin/node",
  ]);
  if (arch !== "arm64") return;
  const name = "t3-0.1.16-darwin-arm64.tar.gz",
    file = path.join(cache, name);
  if (!fs.existsSync(file)) {
    const tmp = file + "." + process.pid;
    exec(
      "curl",
      [
        "-fLsS",
        "--retry",
        "3",
        "--proto",
        "=https",
        "https://github.com/pingdotgg/t3code/releases/download/v0.1.16/" + name,
        "-o",
        tmp,
      ],
      { stdio: "inherit" },
    );
    verify(
      tmp,
      "sha256",
      "a9cb55a39c98e7d135e966edccc222a08c7ddba23c950e6730a3e045efd714b1",
    );
    fs.renameSync(tmp, file);
  }
  verify(
    file,
    "sha256",
    "a9cb55a39c98e7d135e966edccc222a08c7ddba23c950e6730a3e045efd714b1",
  );
  const dest = path.join(resources, "workbench");
  fs.mkdirSync(dest, { recursive: true });
  exec("tar", ["-xzf", file, "-C", dest, "--strip-components", "1"]);
  fs.copyFileSync(
    path.resolve(__dirname, "../LICENSE-T3-Code"),
    path.join(dest, "LICENSE"),
  );
  patchClient(path.join(dest, "client"));
}
module.exports = { bundle, patchClient };
