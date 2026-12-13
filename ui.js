const $ = (s) => document.querySelector(s),
  form = $("form");
let current, editing, state;
function openForm(p) {
  editing = p?.id;
  HTMLFormElement.prototype.reset.call(form);
  if (p) {
    for (const k of ["label", "model", "left"])
      form.elements[k].value = p[k] ?? "";
    if (p.reset) {
      const d = new Date(p.reset);
      form.elements.reset.value = new Date(+d - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
    }
  }
  $("#remove").hidden = !p;
  form.hidden = false;
  form.elements.label.focus();
}
$("#add").onclick = () => openForm();
$("#edit").onclick = () => openForm(current);
$("#cancel").onclick = () => (form.hidden = true);
$("#remove").onclick = () =>
  gp
    .send("remove", { id: editing })
    .catch(() => alert("Oturum verileri tamamen silinemedi."));
$("#reload").onclick = () => gp.send("reload", current);
form.onsubmit = async (e) => {
  e.preventDefault();
  try {
    await gp.send("save", {
      ...Object.fromEntries(new FormData(form)),
      id: editing,
    });
  } catch {
    alert("Hesap kaydedilemedi. Alanları kontrol et.");
  }
};
function draw() {
  $("nav").replaceChildren(
    ...state.profiles.map((p, i) => {
      const b = document.createElement("button");
      if (p === current) b.className = "selected";
      for (const [tag, value] of [
        ["strong", (i < 9 ? "⌘" + (i + 1) + "  " : "") + p.label],
        ["small", p.model],
        ["small", profileStatus(p)],
      ]) {
        const el = document.createElement(tag);
        el.textContent = value;
        b.append(el);
      }
      b.onclick = () => gp.send("select", p);
      return b;
    }),
  );
}
gp.listen((s) => {
  state = s;
  current = s.profiles.find((p) => p.id === s.active);
  form.hidden = true;
  $("section").hidden = !current;
  $("main").style.display = current ? "none" : "grid";
  draw();
});
setInterval(() => state && draw(), 30000);
gp.send("ready");
