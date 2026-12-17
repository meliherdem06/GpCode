import { i as toModule } from "./rolldown-runtime-9C0vUP4u.js";
import { Rz as loadReact } from "./diffRendering-C4CKImKg.js";
const { createElement: h } = toModule(loadReact(), 1);
const tr = () => document.documentElement.lang.startsWith("tr");
export function questionText(label) {
  return tr() && typeof label === "string"
    ? label
        .replace(/^Question\s+(\d+)$/i, "Soru $1")
        .replace(/\(Recommended\)/gi, "(Önerilen)")
    : label;
}
export function QuestionBar({ current, count, jump, disabled, children }) {
  const back = tr() ? "Geri" : "Back",
    label = tr() ? "Soruya git" : "Go to question";
  return h(
    "div",
    { className: "gp-question-bar" },
    current > 0 &&
      h(
        "button",
        { type: "button", disabled, onClick: () => jump(current - 1) },
        h("span", { "aria-hidden": true }, "‹"),
        back,
      ),
    h("div", { className: "gp-question-heading" }, children),
    count > 1 &&
      h(
        "select",
        {
          "aria-label": label,
          title: label,
          value: current,
          disabled,
          onChange: (event) => jump(Number(event.target.value)),
          onKeyDown: (event) => event.stopPropagation(),
        },
        ...Array.from({ length: count }, (_, i) =>
          h("option", { key: i, value: i }, i + 1 + " / " + count),
        ),
      ),
  );
}
