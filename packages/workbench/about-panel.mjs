// Imports match the web client in the T3 Code archive pinned by workbench.cjs.
import { i as toModule } from "./rolldown-runtime-9C0vUP4u.js";
import {
  Rz as loadReact,
  un as usePrimaryEnvironmentId,
} from "./diffRendering-C4CKImKg.js";
import { lC as Link } from "./collapsible-W_gtMjcM.js";
import {
  a as SettingsPage,
  s as SettingsTarget,
} from "./settingsLayout-BfaJaDth.js";
import { Zn as usePrimaryManagedPolicy } from "./ServerUpdateAction-DPHMg1w5.js";
import { attribution, links, version } from "./gpcode-about-info.js";

const { createElement: h, useEffect, useState } = toModule(loadReact(), 1);

function BetaTab(){
  const [selected,select]=useState(false);
  const [info,setInfo]=useState(null);
  const [error,setError]=useState(false);
  const [saving,setSaving]=useState(false);
  async function update(op){
    setSaving(true);
    try {setInfo(await window.gpWorkspace.beta(op));setError(false);}
    catch {setError(true);}
    finally {setSaving(false);}
  }
  useEffect(()=>{update("state");},[]);
  const tr=document.documentElement.lang.startsWith("tr");
  const t=(a,b)=>tr?a:b;
  const title=t("Beta testi","Beta testing");
  if(info?.available===false)return null;
  return h("div",{className:"gp-beta"},
    h("div",{className:"gp-about-actions",role:"tablist","aria-label":t("Güncellemeler","Updates")},
      h("button",{role:"tab","aria-selected":!selected,onClick:()=>select(false)},t("Kararlı sürüm","Stable")),
      h("button",{role:"tab","aria-selected":selected,onClick:()=>select(true)},title,info?.enabled?t(" · Açık"," · On"):"")),
    !selected ? h("p",{role:"tabpanel"},info?.enabled?t("Beta testi açık. Kararlı güncellemeler için Beta testi sekmesinden kapat.","Turn off beta testing to resume stable updates."):t("Kararlı sürüm güncellemeleri etkin.","Stable updates enabled.")):
    h("div",{role:"tabpanel"},
    h("label",null,h("input",{type:"checkbox",role:"switch",checked:!!info?.enabled,disabled:!info || saving,
      onChange:e=>update(e.target.checked?"on":"off")}),t("Geliştirme sürümlerini otomatik indir","Download development builds automatically")),
    h("p",null,t("Beta sürümlerinde hatalar olabilir. Paket İndirilenler’e kaydedilir. Kurulumu sen başlatırsın. Kapatınca kararlı güncellemelere dönersin.",
      "Beta builds may contain bugs. Packages are saved to Downloads for manual installation. Turn off to resume stable updates.")),
    info?.installed && h("p",null,info.installed),
    (error || info?.blocked) && h("p",{role:"alert"},t("Ayar değiştirilemedi. Güncelleme işlemi bitince tekrar dene.","Could not change channel. Retry after the current update.")),
    info?.enabled && h("div",{className:"gp-about-actions"},
      h("button",{type:"button",onClick:()=>update("check")},t("Betayı denetle","Check beta")),
      h("button",{type:"button",onClick:()=>update("show")},t("İndirilenlerde göster","Show in Downloads")))));
}

function external(label, href) {
  return h("a", { href, target: "_blank", rel: "noopener noreferrer" }, label);
}

function row(id, title, description, ...actions) {
  return h(
    SettingsTarget,
    { id, className: "gp-about-row" },
    h("div", null, h("h3", null, title), h("p", null, description)),
    h("div", { className: "gp-about-actions" }, ...actions),
  );
}

function component() {
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const policy = usePrimaryManagedPolicy();
  return h(
    SettingsPage,
    null,
    h(
      "div",
      { className: "gp-about" },
      h(
        "header",
        { className: "gp-about-hero" },
        h("img", {
          src: "/apple-touch-icon.png",
          width: 56,
          height: 56,
          alt: "",
        }),
        h(
          "div",
          null,
          h("h1", null, "GpCode"),
          h(
            "p",
            null,
            "Kodlama ajanların, editörün ve terminalin tek pencerede.",
          ),
        ),
        h(
          "div",
          { className: "gp-about-actions" },
          external("Web sitesi", links.site),
          external("GitHub", links.repository),
        ),
      ),
      h(
        "section",
        { "aria-labelledby": "gp-about-app" },
        h("h2", { id: "gp-about-app" }, "Uygulama"),
        policy &&
          row(
            undefined,
            "Kuruluş",
            `${policy.organization} bu ortamı yönetiyor.`,
            policy.supportUrl && external("Kuruluş desteği", policy.supportUrl),
          ),
        row(
          "app-version",
          `Sürüm ${version}`,
          "Bu cihazda yüklü GpCode sürümü.",
          window.gpWorkspace?.checkForUpdates &&
            h(
              "button",
              {
                type: "button",
                id: "gpcode-check-update",
                onClick: () =>
                  window.gpWorkspace.checkForUpdates().catch(() => {}),
              },
              "Güncellemeleri denetle",
            ),
          external("Sürüm notları", links.releases),
        ),
        h("div", { id: "gpcode-update-status" }),
        window.gpWorkspace?.beta && h(BetaTab),
        row(
          "mobile-app",
          "Mobil erişim",
          "Atölye’ye telefonunun veya tabletinin tarayıcısından bağlan.",
          external("iPhone ve iPad", links.iphone),
          external("Android", links.android),
        ),
        row(
          "welcome-page",
          "Başlangıç",
          "Kodlama ajanını seç, proje klasörünü aç ve telefonunu eşleştir.",
          primaryEnvironmentId &&
            h(
              Link,
              { to: "/welcome", hash: `agents:${primaryEnvironmentId}` },
              "Uygulama kurulumu",
            ),
          external("Başlangıç rehberi", links.welcome),
        ),
      ),
      h(
        "section",
        { "aria-labelledby": "gp-about-legal" },
        h("h2", { id: "gp-about-legal" }, "Gizlilik ve lisanslar"),
        row(
          "privacy-policy",
          "Gizlilik politikası",
          "Yerel veriler ve sağlayıcılar hakkında bilgi edin. Paketlenen çalışma alanında ürün analitiği kapalıdır.",
          external("Politikayı oku", links.privacy),
        ),
        row(
          "open-source-licenses",
          "Açık kaynak lisansları",
          "GpCode, çalışma alanı ve paketlenen araçların lisanslarını incele.",
          h(
            Link,
            { to: "/settings/open-source-licenses" },
            "Lisans bildirimleri",
          ),
          external("Web’deki lisanslar", links.licenses),
        ),
      ),
      h(
        "footer",
        null,
        h("p", null, attribution),
        external("Sorun bildir", links.issues),
      ),
    ),
  );
}

export { component };
