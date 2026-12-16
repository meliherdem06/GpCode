// The pinned upstream panel needs a full upstream desktop bridge. Keep it
// for other hosts and expose only the native picker GpCode actually owns.
import { i as toModule } from "./rolldown-runtime-9C0vUP4u.js";
import { Rz as loadReact } from "./diffRendering-C4CKImKg.js";
import { a as SettingsPage } from "./settingsLayout-BfaJaDth.js";
const { createElement: h, useState } = toModule(loadReact(), 1);
export function GpSnapshot() {
  const tr = document.documentElement.lang.startsWith("tr");
  const [enabled, setEnabled] = useState(
    () => localStorage.getItem("gp:snapshot") === "1",
  );
  const [error, setError] = useState(false);
  const key = window.gpWorkspace.simulatorFrame ? "⌘ ⇧ Y" : "Ctrl Shift Y";
  return h(
    SettingsPage,
    null,
    h(
      "section",
      { className: "gp-about" },
      h("h2", null, tr ? "Anlık görüntüler" : "Snapshots"),
      h(
        "p",
        null,
        tr
          ? "Sistem aracını kullanarak bir alan seç. Görüntüyü panodan sohbete yapıştırabilirsin."
          : "Select an area with the system picker, then paste the image into your chat.",
      ),
      h(
        "label",
        null,
        h("input", {
          type: "checkbox",
          checked: enabled,
          onChange(event) {
            const value = event.target.checked;
            localStorage.setItem("gp:snapshot", value ? "1" : "0");
            setEnabled(value);
          },
        }),
        " ",
        tr ? "GpCode açıkken kısayolu kullan" : "Enable shortcut in GpCode",
        " · ",
        key,
      ),
      h(
        "button",
        {
          className: "gp-limit-link",
          onClick: async () =>
            setError(!(await window.gpWorkspace.captureArea())),
        },
        tr ? "Alan seç…" : "Select area…",
      ),
      error &&
        h(
          "p",
          { role: "alert" },
          tr
            ? "Görüntü alınamadı veya seçim iptal edildi."
            : "Capture failed or was cancelled.",
        ),
    ),
  );
}
