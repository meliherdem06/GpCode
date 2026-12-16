import { i as toModule } from "./rolldown-runtime-9C0vUP4u.js";
import { Rz as loadReact } from "./diffRendering-C4CKImKg.js";
const {
  createElement: h,
  useEffect,
  useRef,
  useState,
} = toModule(loadReact(), 1);

// Load the existing limits view on demand under the same provider registry.
export function LimitPopover({ Item, icon, label, navigate }) {
  const ref = useRef(null);
  const [opened, setOpened] = useState(false);
  const [usage, setUsage] = useState(null);
  const [now, setNow] = useState(Date.now);
  const tr = document.documentElement.lang.startsWith("tr");
  const title = tr ? "Kullanım limitleri" : "Usage limits";
  useEffect(() => {
    if (!opened) return;
    let live = true;
    import("./_chat.usage-B5fDng2v.js").then(
      (mod) => {
        if (live) setUsage(mod);
      },
      () => {
        if (live) setUsage(false);
      },
    );
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [opened]);
  function toggle(event) {
    const box = ref.current;
    if (box.matches(":popover-open")) return box.hidePopover();
    const pos = event.currentTarget.getBoundingClientRect();

    box.style.bottom = innerHeight - pos.top + 8 + "px";
    setNow(Date.now());
    box.showPopover({ source: event.currentTarget });
    box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, pos.left)) + "px";
    box.querySelector(".gp-limit-link").focus({preventScroll:true});
  }
  return [
    h(Item, { key: "button", icon, label, onClick: toggle }),
    h(
      "li",
      {
        key: "limits",
        className: "gp-limits",
        ref,
        popover: "auto",
        role: "dialog",
        "aria-label": title,
        onToggle: (e) => setOpened(e.currentTarget.matches(":popover-open")),
      },
      h("strong", null, title),
      h("div", {className:"gp-limit-content"}, opened &&
        (usage
          ? h(usage.Limits, {
              selectedEnvironmentIds: null,
              hiddenProviders: new Set(usage.preferences().hiddenProviders),
              now,
            })
          : h(
              "p",
              null,
              usage === false
                ? tr
                  ? "Limitler yüklenemedi."
                  : "Could not load limits."
                : "…",
            ))),
      h(
        "button",
        {
          className: "gp-limit-link",
          onClick: () => {
            ref.current.hidePopover();
            if (usage)
              usage.savePreferences({
                ...usage.preferences(),
                metric: "limits",
              });
            navigate();
          },
        },
        tr ? "Tüm limitleri görüntüle →" : "View all limits →",
      ),
    ),
  ];
}
