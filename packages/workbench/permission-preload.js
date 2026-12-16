const { ipcRenderer } = require("electron");
window.addEventListener("DOMContentLoaded", () => {
  const $ = (selector) => document.querySelector(selector);
  const asked = new Set();
  let queued=false;
  let busy = false,
    tr = false;
  const t = (a, b) => (tr ? a : b);
  async function update(action = "status") {
    if (busy) return;
    busy = true;
    try {
      const state = await ipcRenderer.invoke("gp:permissions", action);
      if (!state) return;
      tr = state.tr;
      document.documentElement.lang = tr ? "tr" : "en";
      $("h1").textContent = t(
        "Bilgisayar Kullanımı izinleri",
        "Computer use permissions",
      );
      $("#intro").textContent = t(
        "Ana ekranı açtığında ajanlar görüntüyü seçili sağlayıcıya gönderebilir, tıklayabilir ve yazabilir. Durdurmak için ⌘⇧Esc.",
        "When enabled, agents can send your main display to the provider, click and type. Stop with ⌘⇧Esc.",
      );
      for (const key of ["screen", "accessibility"]) {
        const row = $("#" + key);
        const ready = state[key];
        const screen = key === "screen";
        if (action === key) asked.add(key);
        if (ready) asked.delete(key);
        row.querySelector("span").textContent = ready ? "✓" : "○";
        row.querySelector("span").className = ready ? "ok" : "";
        row.querySelector("b").textContent = screen
          ? t("Ekran ve Sistem Sesi Kaydı", "Screen & System Audio Recording")
          : t("Erişilebilirlik", "Accessibility");
        row.querySelector("small").textContent = ready
          ? t("İzin verildi", "Allowed")
          : screen
            ? t(
                "Ekranı görmek için. Ses kaydedilmez.",
                "View your display. No audio is recorded.",
              )
            : t("Tıklamak ve yazmak için.", "Click and type.");
        const button = row.querySelector("button");
        button.hidden = ready;
        button.textContent = asked.has(key)
          ? t("Ayarları aç", "Open settings")
          : t("İzin iste", "Request");
        button.onclick = () => update(asked.has(key) ? "settings-" + key : key);
      }
      $("#help").textContent = t(
        "Ekran izni verildiğinde GpCode yeniden başlar. Önce işini kaydet. İzin görünmezse yeniden başlat düğmesini kullan.",
        "Save your work before granting screen access. GpCode will restart automatically. If access is not detected, use Restart.",
      );
      $("#app-path").textContent=state.application || "";
      $("#reveal").hidden=!state.application || state.screen;
      $("#reveal").textContent=t("Çalışan uygulamayı Finder’da göster","Show running app in Finder");
      $("#reveal").onclick=()=>update("reveal");
      if(asked.has("screen")) $("#help").textContent=t(
        "Listede yoksa Ekran ve Sistem Sesi Kaydı bölümündeki + düğmesiyle aşağıdaki uygulamayı ekle. İzin algılandığında GpCode yeniden başlar.",
        "If missing, use + under Screen & System Audio Recording to add the app below. GpCode restarts when access is detected.");
      $("#restart").hidden = !asked.has("screen");
      $("#restart").textContent = t("GpCode’u yeniden başlat","Restart GpCode");
      $("#restart").onclick = () => update("restart");
      $("#refresh").textContent = t("Yeniden denetle", "Check again");
      $("#select").textContent = t("Ana ekranı ajana aç", "Enable main display");
      $("#select").disabled = !(state.screen && state.accessibility);
    } catch {
      $("#select").disabled = true;
      $("#help").textContent = t(
        "İzinler denetlenemedi. Sistem Ayarları → Gizlilik ve Güvenlik’i aç.",
        "Could not check permissions. Open System Settings → Privacy & Security.",
      );
    } finally {
      busy = false;
      if(queued){queued=false;void update("screen");}
    }
  }
  ipcRenderer.on("gp:request-screen",()=>{if(busy)queued=true;else void update("screen");});
  $("#refresh").onclick = () => update();
  $("#select").onclick = () => update("select");
  window.addEventListener("focus", () => update());
  update();
});
