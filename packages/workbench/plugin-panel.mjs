import { lC as Link } from "./collapsible-W_gtMjcM.js";
import { i as toModule } from "./rolldown-runtime-9C0vUP4u.js";
import { Rz as loadReact } from "./diffRendering-C4CKImKg.js";
const {
  createElement: h,
  useState,
  useEffect,
  useRef,
} = toModule(loadReact(), 1);

export function PluginPanel({noEnvironment=false}={}) {
  const [provider, setProvider] = useState("codex");
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [pending, setPending] = useState("");
  const [pendingAction,setPendingAction]=useState("");
  const [status, setStatus] = useState("");
  const [registered, setRegistered] = useState(null);
  const [page, setPage] = useState(0);
  const running = useRef(false);
  const api = window.gpWorkspace?.plugins;
  const t = (tr, en) =>
    document.documentElement.lang.startsWith("tr") ? tr : en;
  const claude = provider === "claude";
  const messages = {
    missing: claude
      ? t(
          "Claude Code bulunamadı. Sağlayıcılar’dan Claude Code’u kurup tekrar dene.",
          "Install Claude Code under Providers, then try again.",
        )
      : t(
          "Codex bulunamadı. Kurulumu kontrol et.",
          "Codex not found. Check your installation.",
        ),
    source: t(
      "Katalog adresi doğrulanamadı. Claude Code kaynaklarını kontrol et.",
      "Cannot verify marketplace. Check Claude Code sources.",
    ),
    timeout: t(
      "İşlem zaman aşımına uğradı. Kurulum durumunu yenile.",
      "Timed out. Refresh to check installation.",
    ),
    busy: t(
      "Başka bir işlem sürüyor. Birazdan yenile.",
      "Another operation is running. Refresh shortly.",
    ),
    verify: t(
      "Değişiklik doğrulanamadı. Listeyi yenile.",
      "Could not verify change. Refresh the list.",
    ),
    failed: t(
      "İşlem tamamlanamadı. Ağ bağlantını ve sağlayıcının komut satırı sürümünü kontrol et.",
      "Operation failed. Check connectivity and provider CLI version.",
    ),
    installed: t(
      "Kuruldu. Yeni bir sohbet aç. Bazı eklentiler ayrıca oturum açmanı veya uygulamayı yeniden başlatmanı gerektirir.",
      "Installed. Start a new chat. Some plugins require sign-in or restart.",
    ),
    removed: t("Eklenti kaldırıldı.", "Plugin removed."),
    connected: t("Resmî katalog eklendi.", "Official marketplace added."),
  };
  async function load(action = "list", id) {
    if (!api || running.current) return;
    running.current = true;
    setPendingAction(action);
    setPending(id || action);
    setStatus("");
    try {
      const result = await api(provider, action, id);
      if (result.cancelled) return;
      if (result.error) {
        setStatus(messages[result.error] || messages.failed);
        return;
      }
      setItems(result.items);
      setRegistered(result.registered);
      setPage(0);
      const changedItem=result.items.find(item=>item.id===id);
      if(changedItem?.chat==="login")
        setStatus(t("Canva hesabını bağla ve tarayıcıda erişimi onayla.","Connect Canva and approve access in your browser."));
      else if(changedItem?.chat==="ready")
        setStatus(t("Canva bağlandı. Yeni bir Codex sohbeti aç.","Canva connected. Start a new Codex chat."));
      else if(changedItem?.chat==="unavailable" || changedItem?.chat==="unsupported")
        setStatus(t("Sohbet araçları doğrulanamadı. Yenile ve tekrar dene.","Could not verify chat tools. Refresh and retry."));
      else if (result.changed)
        setStatus(
          action === "connect"
            ? messages.connected
            : action === "remove"
              ? messages.removed
              : messages.installed,
        );
    } catch {
      setStatus(messages.failed);
    } finally {
      running.current = false;
      setPending("");
    }
  }
  useEffect(() => {
    load();
  }, [provider]);
  if (!api) return null;
  const button = (label, click, active = false, disabled = false) =>
    h(
      "button",
      {
        type: "button",
        disabled: !!pending || disabled,
        onClick: click,
        "data-selected": active,
      },
      label,
    );
  const name = provider === "codex" ? "Codex" : "Claude Code";
  const search = query.toLowerCase().trim();
  const results = items.filter(
    (item) =>
      (filter === "all" ||
        (filter === "installed" && item.installed) ||
        filter === item.market) &&
      (!search ||
        (item.name + " " + item.description + " " + item.market)
          .toLowerCase()
          .includes(search)),
  );
  const size = 6;
  const select = (value) => {
    setFilter(value);
    setPage(0);
  };
  const switchTo = (value) => {
    if (provider === value) return;
    setItems([]);
    setRegistered(null);
    select("all");
    setProvider(value);
  };
  const tabs = [
    ["all", t("Tümü", "All")],
    ["installed", t("Kurulu", "Installed")],
  ];
  if (claude)
    tabs.push(
      ["claude-plugins-official", t("Resmî", "Official")],
      ["anthropic-plugin-directory", t("Topluluk", "Community")],
    );
  return h(
    "section",
    { id:"gp-plugins", className: "gp-plugins", "aria-busy": !!pending },
    h(
      "header",
      null,
      h("h2", null, t("Eklentiler", "Plugins")),
      !noEnvironment && button(t("MCP sunucuları", "MCP servers"), (e) =>
        e.currentTarget
          .closest(".gp-plugins")
          ?.nextElementSibling?.scrollIntoView({ block: "start" }),
      ),
      button(t("Yenile", "Refresh"), () => load()),
    ),
    h(
      "nav",
      null,
      button("Codex", () => switchTo("codex"), !claude),
      button("Claude Code", () => switchTo("claude"), claude),
    ),
    h(
      "p",
      null,
      claude
        ? t(
            "Bu Mac veya PC’deki Claude Code kullanıcı hesabına kurulur. Topluluk eklentileri üçüncü taraflara aittir.",
            "Installs for the local Claude Code user. Community plugins are from third parties.",
          )
        : t(
            "Sohbette doğrulanan Codex becerileri ve Canva. Bağlantı bu cihazdaki GpCode hesapları arasında paylaşılır.",
            "Verified Codex skills and Canva. Connections are shared across GpCode profiles on this device.",
          ),
    ),
    claude &&
      registered === false &&
      button(
        t("Resmî Claude kataloğunu ekle", "Add official Claude marketplace"),
        () => load("connect"),
      ),
    h("input", {
      type: "search",
      value: query,
      placeholder: t("Eklenti ara…", "Find a plugin…"),
      "aria-label": t("Eklenti ara", "Search plugins"),
      onChange: (e) => {
        setQuery(e.target.value);
        setPage(0);
      },
    }),
    h(
      "nav",
      null,
      ...tabs.map(([value, label]) =>
        button(label, () => select(value), filter === value),
      ),
      h("small", null, results.length),
    ),
    h(
      "p",
      { role: "status" },
      pending
        ? String(pending).startsWith("canva@") && (pendingAction==="login" || pendingAction==="install")
          ? t("Tarayıcıda Canva bağlantısını onayla…","Approve Canva access in your browser…")
          : t("İşlem sürüyor…", "Working…")
        : status ||
            (!results.length
              ? items.length
                ? t("Eşleşme yok.", "No matches.")
                : name +
                  t(
                    " için uyumlu eklenti bulunamadı. Ağ bağlantısını ve Git kurulumunu kontrol edip yenile.",
                    " has no compatible plugins. Check your connection and Git installation, then refresh.",
                  )
              : ""),
    ),
    !pending &&
      !items.length &&
      h(
        Link,
        { to: "/settings/providers", className: "underline" },
        t("Sağlayıcı ayarlarını aç", "Open provider settings"),
      ),
    ...results.slice(page * size, (page + 1) * size).map((item) =>
      h(
        "article",
        { key: item.id },
        h(
          "div",
          null,
          h("strong", null, item.name),
          h(
            "small",
            null,
            [
              item.market,
              item.version,
              item.installed
                ? item.enabled
                  ? t("Kurulu", "Installed")
                  : t("Devre dışı", "Disabled")
                : "",
            ]
              .filter(Boolean)
              .join(" · "),
          ),
          item.chat && h("p", {role:"status"}, {
            login:t("Bağlantı gerekli · Canva araçları kapalı","Sign in to enable Canva tools"),
            ready:t("Bağlı · "+item.tools+" araç", "Connected · "+item.tools+" tools"),
            skills:t("Yerel beceriler · Yeni Codex sohbetinde kullan","Local skills · Use in a new Codex chat"),
            unsupported:t("Bu kurulum desteklenmiyor","Unsupported installation"),
            unavailable:t("Araç bulunamadı · Bağlantıyı denetle ve yenile","No tools available · Check connection and refresh")
          }[item.chat]),
          item.chat==="login" && button(t("Canva’ya bağlan","Connect Canva"),()=>load("login",item.id),true),
          item.description && h("p", null, item.description),
        ),
        button(
          item.installed ? t("Kaldır", "Remove") : t("Kur", "Install"),
          () => load(item.installed ? "remove" : "install", item.id),
          !item.installed,
        ),
      ),
    ),
    results.length > size &&
      h(
        "footer",
        null,
        button(t("Önceki", "Previous"), () => setPage(page - 1), false, !page),
        h("span", null, page + 1 + " / " + Math.ceil(results.length / size)),
        button(
          t("Sonraki", "Next"),
          () => setPage(page + 1),
          false,
          (page + 1) * size >= results.length,
        ),
      ),
  );
}
