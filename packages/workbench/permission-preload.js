const { ipcRenderer } = require("electron");
window.addEventListener("DOMContentLoaded", () => {
  const $ = (selector) => document.querySelector(selector);
  const asked = new Set();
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
        "İzinler paylaşımı başlatmaz. Yalnızca seçip onayladığın pencere paylaşılır.",
        "Permissions do not start sharing. Only the window you select and confirm is shared.",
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
                "Pencereyi görmek için. Ses kaydedilmez.",
                "View the window. No audio is recorded.",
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
        "GpCode listede yoksa Sistem Ayarları’nda + ile Uygulamalar’dan ekle. macOS isterse GpCode’u kapatıp yeniden aç.",
        "If GpCode is missing, use + in System Settings to add it from Applications. Restart GpCode if macOS asks.",
      );
      $("#refresh").textContent = t("Yeniden denetle", "Check again");
      $("#select").textContent = t("Pencere seç…", "Choose window…");
      $("#select").disabled = !(state.screen && state.accessibility);
    } catch {
      $("#select").disabled = true;
      $("#help").textContent = t(
        "İzinler denetlenemedi. Sistem Ayarları → Gizlilik ve Güvenlik’i aç.",
        "Could not check permissions. Open System Settings → Privacy & Security.",
      );
    } finally {
      busy = false;
    }
  }
  $("#refresh").onclick = () => update();
  $("#select").onclick = () => update("select");
  window.addEventListener("focus", () => update());
  update();
});
