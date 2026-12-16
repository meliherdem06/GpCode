import { i as toModule } from "./rolldown-runtime-9C0vUP4u.js";
import { Rz as loadReact } from "./diffRendering-C4CKImKg.js";
import { lC as Link } from "./collapsible-W_gtMjcM.js";

const {
  createElement: h,
  useRef,
  useState,
  useEffect,
} = toModule(loadReact(), 1);
const paths = {
  down: "m7 10 5 5 5-5",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
  write:
    "M11 4H6a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-5M8 16l1-4L18 3a2.12 2.12 0 0 1 3 3l-9 9-4 1Z",
  spaces:
    "M7 7h7q3 0 3 3v7q0 3-3 3H7q-3 0-3-3v-7q0-3 3-3Zm1-3 9-1q3 0 3 3l1 8q0 2-2 2",
  tasks:
    "M7 4h10a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4ZM8 2v4m8-4v4M3 9h18m-12 6 2 2 4-4",
  review:
    "M6 8v8m12 0v-5q0-6-6-6h-1m3-3-3 3 3 3M8 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm0 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm12 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  tools:
    "M12 3a9 9 0 1 1-9 9 9 9 0 0 1 9-9Zm-1 0v5h2a2 2 0 0 1 0 4h-2v2a2 2 0 0 1-4 0v-2H3m8 9v-4h2a2 2 0 0 0 4 0h2",
  more: "M4 4h6v6H4zM4 14h6v6H4zM14 4h6v6h-6zM17 14v6m-3-3h6",
};
function icon(name) {
  return h(
    "svg",
    {
      viewBox: "0 0 24 24",
      width: 16,
      height: 16,
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.65,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": true,
    },
    h("path", { d: paths[name] }),
  );
}

export function SidebarHeader({
  NativeSearch,
  projectCount,
  addProject,
  ...props
}) {
  const root = useRef(null);
  const [search, setSearch] = useState(false);
  const [menu, setMenu] = useState("");
  const [lang, setLang] = useState(document.documentElement.lang);
  useEffect(() => {
    const observer = new MutationObserver(() =>
      setLang(document.documentElement.lang),
    );
    observer.observe(document.documentElement, { attributeFilter: ["lang"] });
    setLang(document.documentElement.lang);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!menu) return;
    const close = (e) => {
      if (!root.current?.contains(e.target)) setMenu("");
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, [menu]);
  const t = (tr, en) => (lang.startsWith("tr") ? tr : en);
  const action = (name, children, onClick, other = {}) =>
    h(
      "button",
      { type: "button", className: name, onClick, ...other },
      ...children,
    );
  const link = (to, label, name, count) =>
    h(
      Link,
      {
        to,
        key: to,
        className: name ? "gp-nav-row" : "gp-nav-item",
        onClick: () => setMenu(""),
      },
      name && icon(name),
      h("span", null, label),
      count > 0 && h("span", { className: "gp-nav-count" }, count),
    );
  function toggle(kind) {
    setMenu(menu === kind ? "" : kind);
  }
  function closeSearch() {
    if (props.searchQuery) props.onClearSearch();
    setSearch(false);
    root.current.querySelector(".gp-search-toggle").focus();
  }
  const expanded = search || props.isSearching;
  const collapse = () =>
    root.current
      .closest("[data-sidebar=sidebar]")
      ?.querySelector("[data-sidebar=trigger]")
      ?.click();
  const text = t("Sohbetlerde ara", "Search chats");
  return h(
    "div",
    {
      ref: root,
      className: "gp-navigation",
      onKeyDown: (e) => {
        if (e.key === "Escape" && menu) {
          e.stopPropagation();
          root.current.querySelector('[data-gp-menu="' + menu + '"]').focus();
          setMenu("");
        } else if (e.key === "Escape" && expanded) closeSearch();
      },
    },
    h(
      "div",
      { className: "gp-nav-top" },
      action("gp-brand", ["GpCode", icon("down")], () => toggle("brand"), {
        "aria-expanded": menu === "brand",
        "data-gp-menu": "brand",
      }),
      menu === "brand" &&
        h(
          "div",
          { className: "gp-nav-popup" },
          link("/settings/general", t("Ayarlar", "Settings")),
          action("gp-nav-item", [t("Proje ekle", "Add project")], () => {
            setMenu("");
            addProject();
          }),
          action(
            "gp-nav-item",
            [t("Kenar çubuğunu gizle", "Hide sidebar")],
            () => {
              setMenu("");
              collapse();
            },
          ),
        ),
      h(
        "div",
        { className: "gp-project-filter", onClick: () => setMenu("") },
        props.projectScope,
      ),
      action(
        "gp-search-toggle",
        [icon("search")],
        () => {
          setMenu("");
          if (expanded) return closeSearch();
          setSearch(true);
          props.searchInputRef.current?.focus();
        },
        { "aria-label": text, "aria-expanded": expanded, title: text },
      ),
    ),
    h(
      "div",
      {
        className: "gp-nav-search",
        "data-open": expanded,
        onFocus: () => setSearch(true),
      },
      h(NativeSearch, { ...props, hasProjects: false, projectScope: null }),
    ),
    !expanded &&
      h(
        "nav",
        {
          className: "gp-shortcuts",
          "aria-label": t("Kısayollar", "Shortcuts"),
        },
        action(
          "gp-nav-row",
          [icon("write"), t("Yeni sohbet", "New chat")],
          (event) => {
            setMenu("");
            if (props.newThreadDisabled) addProject();
            else props.onNewThread(event);
          },
        ),
        link(
          "/settings/projects",
          t("Çalışma alanları", "Workspaces"),
          "spaces",
          projectCount,
        ),
        link("/settings/scheduled-tasks", t("Görevler", "Tasks"), "tasks"),
        link("/pull-requests", t("Kod incelemesi", "Code review"), "review"),
        link("/settings/tools", t("Eklentiler", "Extensions"), "tools"),
        action(
          "gp-nav-row",
          [icon("more"), t("Daha fazla", "More")],
          () => toggle("more"),
          { "aria-expanded": menu === "more", "data-gp-menu": "more" },
        ),
        menu === "more" &&
          h(
            "div",
            { className: "gp-nav-popup gp-more-links" },
            link("/issues", t("Sorunlar", "Issues")),
            link("/usage", t("Kullanım", "Usage")),
            link("/settings/archived", t("Arşiv", "Archive")),
            link("/settings/providers", t("Sağlayıcılar", "Providers")),
          ),
      ),
  );
}
