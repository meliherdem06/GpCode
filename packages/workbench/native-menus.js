// Keep Electron's platform-specific shortcuts and native editing actions.
function editingMenus(turkish) {
  if (!turkish) return [{ role: "editMenu" }, { role: "viewMenu" }];
  const items = (entries) =>
    entries.map((entry) =>
      entry ? { role: entry[0], label: entry[1] } : { type: "separator" },
    );
  return [
    {
      label: "Düzenle",
      submenu: items([
        ["undo", "Geri al"],
        ["redo", "Yinele"],
        null,
        ["cut", "Kes"],
        ["copy", "Kopyala"],
        ["paste", "Yapıştır"],
        ...(process.platform === "darwin"
          ? [["pasteAndMatchStyle", "Biçemle eşleştirerek yapıştır"]]
          : []),
        ["delete", "Sil"],
        ["selectAll", "Tümünü seç"],
        ...(process.platform === "darwin"
          ? [
              null,
              ["startSpeaking", "Sesli okumaya başla"],
              ["stopSpeaking", "Sesli okumayı durdur"],
            ]
          : []),
      ]),
    },
    {
      label: "Görünüm",
      submenu: items([
        ["reload", "Yeniden yükle"],
        ["forceReload", "Önbelleği kullanmadan yeniden yükle"],
        ["toggleDevTools", "Geliştirici araçlarını aç/kapat"],
        null,
        ["resetZoom", "Gerçek boyut"],
        ["zoomIn", "Yakınlaştır"],
        ["zoomOut", "Uzaklaştır"],
        null,
        ["togglefullscreen", "Tam ekranı aç/kapat"],
      ]),
    },
  ];
}
module.exports = { editingMenus };
