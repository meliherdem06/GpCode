import { i as toModule } from "./rolldown-runtime-9C0vUP4u.js";
import { Rz as loadReact } from "./diffRendering-C4CKImKg.js";
import { key, read, save } from "./gp-studio-core.js";
const { createElement: h, useState, useEffect } = toModule(loadReact(), 1);
const box = (className, ...children) => h("div", { className }, ...children);
export function useMaintenance({ project, env }) {
  const folder = project?.workspaceRoot,
    id = "maintenance:" + key(env, project?.id);
  const [auto, set] = useState(() => read(id, false)),
    [report, show] = useState(null);
  async function call(action, sha) {
    const data = await window.gpWorkspace?.teamGit(action, { folder, sha });
    if (!data || data.error) throw Error(data?.error || "cancel");
    if (action === "audit")
      show({ ...data, at: new Date().toLocaleTimeString() });
    return data;
  }
  useEffect(() => {
    if (!auto || !folder) return;
    const scan = () =>
      call("audit").catch((e) => {
        if (e.message === "cancel") {
          save(id, false);
          set(false);
        }
      });
    scan();
    const timer = setInterval(scan, 3600000);
    return () => clearInterval(timer);
  }, [folder, auto]);
  return {
    auto,
    toggle: (value) => {
      save(id, value);
      set(value);
    },
    report,
    call,
  };
}
export function Tools({ maintenance: { auto, toggle, report, call }, t }) {
  const [busy, lock] = useState(false),
    [msg, say] = useState(""),
    [list, history] = useState([]),
    [selected, pick] = useState(null),
    [trees, show] = useState([]);
  const button = (label, onClick) =>
    h("button", { type: "button", disabled: busy, onClick }, label);
  const action = (label, fn) =>
    button(label, async () => {
      lock(true);
      say("");
      try {
        await fn();
      } catch (e) {
        say(
          e.message === "cancel"
            ? t("İptal edildi", "Cancelled")
            : ["changed", "dirty"].includes(e.message)
              ? t(
                  "Önce yerel değişiklikleri kaydet.",
                  "Save your local changes first.",
                )
              : t(
                  "Yerel proje ve Git erişimini kontrol et.",
                  "Check local project and Git access.",
                ),
        );
      } finally {
        lock(false);
      }
    });
  const done = t("Tamamlandı", "Done");
  return box(
    "gp-stack",
    msg && h("p", { role: "status" }, msg),
    box(
      "gp-card",
      h("h3", null, t("Otomatik bakım", "Automatic maintenance")),
      h(
        "label",
        null,
        h("input", {
          type: "checkbox",
          checked: auto,
          onChange: (e) => toggle(e.target.checked),
        }),
        t(
          " Proje açıkken saatte bir tara",
          " Scan hourly while project is open",
        ),
      ),
      action(t("Şimdi tara", "Scan now"), () => call("audit")),
      report &&
        box(
          "gp-stack",
          h(
            "small",
            null,
            report.at +
              (report.partial ? t(" · Kısmi tarama", " · Partial scan") : ""),
          ),
          h(
            "pre",
            null,
            [
              t(
                "Kaynakta adı geçmeyen bağımlılıklar",
                "Dependencies absent from scanned sources",
              ),
              report.unused.join(", ") || "—",
              t("Büyük dosyalar", "Large files"),
              ...report.large.map(
                (f) => (f.size / 1048576).toFixed(1) + " MB · " + f.name,
              ),
              t("Derleme ve önbellek klasörleri", "Build and cache folders"),
              ...report.caches,
            ].join("\n"),
          ),
        ),
    ),
    box(
      "gp-card",
      h("h3", null, t("Akıllı disk temizliği", "Smart cleanup")),
      h(
        "small",
        null,
        t(
          "Yalnızca projeye uygulanmış ekip görevlerindeki temiz Git çalışma klasörleri.",
          "Only clean worktrees from applied team jobs.",
        ),
      ),
      action(t("Klasörleri bul", "Find worktrees"), async () => {
        const r = await call("candidates");
        show(r.trees);
        say(String(r.trees.length) + t(" klasör", " folders"));
      }),
      !!trees.length && h("pre", null, trees.join("\n")),
      !!trees.length &&
        action(t("İncele ve temizle", "Review and clean"), async () => {
          const data = await call("cleanup");
          show([]);
          say(done + " · " + (data.removed?.length || 0));
        }),
    ),
    box(
      "gp-card",
      h("h3", null, t("Zaman makinesi", "Time machine")),
      h(
        "small",
        null,
        t(
          "Geçmişten geri yükleme çalışma dosyalarını değiştirir. Git dalı ve kayıtlar korunur.",
          "Restoring updates working files while keeping the branch and commits intact.",
        ),
      ),
      action(t("Git geçmişini getir", "Load Git history"), async () => {
        history((await call("history")).commits);
        pick(null);
      }),
      selected &&
        box(
          "gp-card",
          h("b", null, selected.title),
          h(
            "pre",
            null,
            selected.files.join("\n") || t("Fark yok", "No changes"),
          ),
          !!selected.files.length &&
            action(
              t("Bu noktaya geri yükle", "Restore this revision"),
              async () => {
                await call("restore", selected.hash);
                pick(null);
                say(done);
              },
            ),
        ),
      ...list.map((c) =>
        action(
          c.date + " · " + c.hash.slice(0, 7) + " · " + c.title,
          async () => pick({ ...c, ...(await call("changes", c.hash)) }),
        ),
      ),
    ),
  );
}
