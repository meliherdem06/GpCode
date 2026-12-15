const site = "https://melih.io/gpcode/";
const repository = "https://github.com/meliherdem06/GpCode";
const links = {
  site,
  repository,
  releases: `${repository}/releases`,
  issues: `${repository}/issues`,
  iphone: `${site}mobile/#ios`,
  android: `${site}mobile/#android`,
  welcome: `${site}welcome/`,
  privacy: `${site}privacy/`,
  licenses: `${site}licenses/`,
};
const attribution =
  "GpCode bağımsız bir projedir. Apple Silicon çalışma alanı, MIT lisanslı T3 Code kaynak kodunu içerir. GpCode’un T3 Tools, OpenAI veya Anthropic ile resmî bir bağlantısı yoktur.";

function configureAbout(app) {
  app.setAboutPanelOptions({
    applicationName: "GpCode",
    applicationVersion: app.getVersion(),
    copyright: "MIT © 2026 GpCode contributors · T3 Tools Inc.",
    credits: attribution,
    website: links.site,
  });
}

function helpMenu(shell) {
  return {
    role: "help",
    label: "Yardım",
    submenu: [
      ["GpCode web sitesi", links.site],
      ["Başlangıç rehberi", links.welcome],
      ["iPhone ve iPad ile bağlan", links.iphone],
      ["Android ile bağlan", links.android],
      ["Sürüm notları", links.releases],
      ["Gizlilik politikası", links.privacy],
      ["Açık kaynak lisansları", links.licenses],
      ["Sorun bildir", links.issues],
    ].map(([label, url]) => ({
      label,
      click: () => shell.openExternal(url).catch(() => {}),
    })),
  };
}

module.exports = { links, attribution, configureAbout, helpMenu };
