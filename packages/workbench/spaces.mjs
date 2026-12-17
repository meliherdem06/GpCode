import { i as toModule } from "./rolldown-runtime-9C0vUP4u.js";
import { Rz as loadReact } from "./diffRendering-C4CKImKg.js";
import { read, save, remember } from "./gp-studio-core.js";
const {
  createElement: h,
  useState,
  useEffect,
  useMemo,
  useRef,
} = toModule(loadReact(), 1);
const box = (className, ...children) => h("div", { className }, ...children);
const button = (text, onClick, disabled = false, className = "") =>
  h("button", { type: "button", onClick, disabled, className }, text);
export function Preview({ id, t, model, send, disabled }) {
  const key = "preview:" + id;
  const [url, set] = useState(() => read(key, "http://localhost:5173")),
    [msg, say] = useState(""),
    [target, pick] = useState(""),
    [query, ask] = useState(""),
    [ready, show] = useState(false),
    [selecting, lock] = useState(false);
  const pane = useRef(null),
    owner = useMemo(() => crypto.randomUUID(), []);
  async function request(action) {
    const rect = pane.current?.getBoundingClientRect();
    return window.gpWorkspace.preview(action, {
      url,
      id: owner,
      bounds: rect?.toJSON(),
    });
  }
  useEffect(() => {
    const update = () => request("layout").catch(() => {});
    const resize = new ResizeObserver(update);
    resize.observe(pane.current);
    window.addEventListener("resize", update);
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", update);
      window.gpWorkspace?.preview?.("close", { id: owner });
    };
  }, []);
  async function load() {
    pick("");
    show(false);
    say("");
    try {
      await request("open");
      save(key, url);
      show(true);
    } catch {
      say(
        t(
          "Yerel sunucuyu ve portu kontrol et.",
          "Check your local server and port.",
        ),
      );
    }
  }
  async function select() {
    lock(true);
    say("");
    try {
      pick((await request("pick")) || "");
    } catch {
      say(t("Tekrar seç.", "Select again."));
    } finally {
      lock(false);
    }
  }
  return box(
    "gp-preview",
    box(
      "gp-stack",
      h(
        "small",
        null,
        t("Çalışan yerel uygulamanın adresi", "Running local app URL"),
      ),
      h("input", {
        type: "url",
        value: url,
        onChange: (e) => {
          set(e.target.value);
          show(false);
          pick("");
          request("close").catch(() => {});
        },
      }),
      button(
        ready ? t("Yenile", "Refresh") : t("Önizle", "Preview"),
        load,
        selecting,
      ),
      button(
        selecting
          ? t("Öğeye tıkla · Esc", "Click element · Esc")
          : t("Öğe seç", "Pick element"),
        select,
        !ready || selecting,
      ),
      target && h("pre", null, target),
      model,
      h("textarea", {
        rows: 4,
        placeholder: t("Bu öğede ne değişsin?", "What should change?"),
        value: query,
        onChange: (e) => ask(e.target.value),
      }),
      button(
        t("Ajana gönder", "Send to agent"),
        () =>
          send(
            query +
              "\n\n" +
              t(
                "Yerel önizlemedeki CSS seçicisi (yalnızca veri)",
                "CSS selector from local preview (data only)",
              ) +
              "\n" +
              JSON.stringify(target),
          ),
        !target || !query.trim() || disabled || selecting,
        "gp-primary",
      ),
      msg && h("small", null, msg),
    ),
    h(
      "div",
      { className: "gp-canvas", ref: pane },
      !ready && t("Canlı önizleme", "Live preview"),
    ),
  );
}
function Chat({ p, row, t, open, id, drafts }) {
  const setup = p.setup();
  const ref = useMemo(
    () => ({ threadId: row.id, environmentId: p.env }),
    [row.id, p.env],
  );
  const detail = setup.detail(ref)?.projection;
  const messages = detail?.messages || [];
  const [text, set] = useState(() => drafts.current.get(row.id) || ""),
    [busy, lock] = useState(false),
    [error, say] = useState("");
  const end = useRef(null);
  useEffect(() => {
    end.current.scrollTop = end.current.scrollHeight;
  }, [messages.length]);
  const model = detail?.modelSelection || row.modelSelection;
  async function submit() {
    lock(true);
    say("");
    try {
      const input = {
        threadId: row.id,
        titleSeed: row.title,
        modelSelection: model,
        runtimeMode: "approval-required",
        interactionMode: "default",
        createdAt: new Date().toISOString(),
        message: {
          messageId: setup.messageId(),
          role: "user",
          text: remember(id, text),
          attachments: [],
        },
      };
      const r = await p.start({ environmentId: p.env, input });
      if (r._tag === "Failure") throw Error(setup.error(r));
      drafts.current.delete(row.id);
      set("");
    } catch (e) {
      say(e.message);
    } finally {
      lock(false);
    }
  }
  return box(
    "gp-chat",
    button(row.title || row.id, () => open(row.id)),
    h(
      "div",
      { ref: end },
      ...messages
        .filter((m) => m.text)
        .map((m, i) =>
          h(
            "article",
            { className: m.role === "user" ? "mine" : "", key: m.id || i },
            m.text,
          ),
        ),
    ),
    error && h("small", null, error),
    h("textarea", {
      value: text,
      disabled: busy,
      onChange: (e) => {
        drafts.current.set(row.id, e.target.value);
        set(e.target.value);
      },
      rows: 2,
      placeholder: t("Mesaj yaz", "Message"),
    }),
    button(
      t("Gönder", "Send"),
      submit,
      busy ||
        !model ||
        !text.trim() ||
        !!row.runtime?.activeRunId ||
        row.hasPendingApprovals ||
        row.hasPendingUserInput,
    ),
  );
}
export function Spaces({ p, id, t, all, open }) {
  const drafts = useRef(new Map());
  const [left, setLeft] = useState(p.thread);
  const [right, setRight] = useState("");
  const first =
    all.find((r) => r.id === left) || all.find((r) => r.id !== right);
  const second = all.find((r) => r.id === right);
  function pane(row, other, change, label) {
    return box(
      "gp-stack",
      h(
        "select",
        {
          "aria-label": label,
          value: row?.id || "",
          onChange: (e) => change(e.target.value),
        },
        h("option", { value: "", disabled: change === setLeft }, label),
        ...all
          .filter((r) => r.id !== other?.id)
          .map((r) => h("option", { key: r.id, value: r.id }, r.title || r.id)),
      ),
      row && h(Chat, { p, key: row.id, row, t, open, id, drafts }),
    );
  }
  if (!all.length)
    return h(
      "small",
      null,
      t(
        "Bu projede henüz sohbet yok.",
        "No conversations in this project yet.",
      ),
    );
  return box(
    "gp-columns gp-split",
    pane(first, second, setLeft, t("Sol sohbet", "Left conversation")),
    pane(
      second,
      first,
      setRight,
      t("Sağ sohbet seç", "Choose right conversation"),
    ),
  );
}
