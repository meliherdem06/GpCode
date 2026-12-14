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
        ["small", state.mode ? state.sessions[p.id]?.model : p.model],
        [
          "small",
          state.mode ? summary(state.sessions[p.id]) : profileStatus(p),
        ],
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
  if (current) drafts.set(draftKey(), $("#prompt").value);
  if (
    recording &&
    (!s.mode ||
      current?.id !== s.active ||
      current?.folder !== s.profiles.find((x) => x.id === s.active)?.folder)
  )
    cancelVoice();
  resetPanel(s);
  state = s;
  current = s.profiles.find((p) => p.id === s.active);
  $("#prompt").value = drafts.get(draftKey()) || "";
  $("#overview").hidden = !current || !s.mode;
  $("#cx").hidden = !current || !s.mode;
  $("#mode").textContent = s.mode ? "ChatGPT web aç" : "Codex aç";
  $("#reload").hidden = s.mode;
  display();
  form.hidden = true;
  $("section").hidden = !current;
  $("main").style.display = current ? "none" : "grid";
  draw();
});
setInterval(() => state && draw(), 30000);
const drafts = new Map();
function draftKey() {
  const s = state?.sessions[current?.id];
  return JSON.stringify([current?.id, current?.folder, s?.status, s?.index]);
}
function summary(s) {
  if (!s?.connected) return s?.status || "Codex aç";
  return s.limits.length
    ? s.limits
        .slice(0, 2)
        .map((l) => "%" + l.remaining)
        .join(" / ") + " kaldı"
    : "Kota alınamadı";
}
function display() {
  if (!current || !state.mode) return;
  const s = state.sessions[current.id];
  if (!s) return;
  $("#notice").textContent =
    s.historyError ||
    (s.device ? "Cihaz izni açık · " + s.device + " · tek yanıt" : "");
  $("#arm").textContent = s.device
    ? "Cihaz iznini kaldır"
    : "Codex’e cihaz izni ver";
  $("#project").textContent = current.folder?.split("/").pop() || "Proje aç";
  $("#project").title = current.folder || "";
  $("#write").disabled = !current.folder || s.busy;
  $("#write").textContent = s.writable ? "Düzenleme açık" : "Salt okunur";
  $("#stop").hidden = !s.busy;
  $("#chats").disabled = $("#newchat").disabled = s.busy;
  $("#chats").replaceChildren(
    ...s.titles.map((name, i) => new Option(name, i, false, i === s.index)),
  );
  $("#account").textContent = s.status;
  $("#login").hidden = !!s.connected;
  $("#models").replaceChildren(
    ...s.models.map((m) => new Option(m.label, m.id, false, m.id === s.model)),
  );
  $("#models").disabled = s.busy || !s.connected;
  $("#send").disabled = s.busy || !s.model || !s.connected;
  $("#send").textContent = s.busy ? "Yanıt bekleniyor…" : "Gönder";
  $("#limits").replaceChildren(
    ...s.limits.map((l) => {
      const box = document.createElement("small"),
        bar = document.createElement("progress");
      bar.max = 100;
      bar.value = l.remaining;
      const period =
        l.minutes === 10080
          ? "Haftalık"
          : l.minutes % 60 === 0 && l.minutes
            ? l.minutes / 60 + " saat"
            : l.minutes
              ? l.minutes + " dk"
              : "";
      box.append(
        l.name + " " + period + " · %" + l.remaining + " kaldı",
        bar,
        l.reset ? "Yenilenme " + new Date(l.reset).toLocaleString("tr-TR") : "",
      );
      return box;
    }),
  );
  if (!s.limits.length)
    $("#limits").textContent = s.connected
      ? "Codex kotası alınamadı."
      : "Codex CLI gereklidir. Bu profilin hesabıyla tarayıcıdan giriş yap.";
  showTasks();
  overview();
  const log = $("#log");
  log.replaceChildren(
    ...s.messages.map((m) => {
      const el = document.createElement("article");
      el.textContent = m.text;
      if (m.user) el.className = "mine";
      return el;
    }),
  );
  log.scrollTop = log.scrollHeight;
}
gp.codex((id, s) => {
  if (!state) return;
  const before = draftKey();
  if (current?.id === id) drafts.set(before, $("#prompt").value);
  state.sessions[id] = s;
  if (current?.id === id && before !== draftKey()) {
    if (recording) cancelVoice();
    setImage(null);
    $("#prompt").value = drafts.get(draftKey()) || "";
  }
  if (current?.id === id) display();
  if (state.mode) {
    draw();
    if (id !== current?.id) overview();
  }
});
async function action(op, data = {}) {
  try {
    await gp.send(op, { id: current.id, ...data });
    return true;
  } catch (e) {
    alert(e.message);
    return false;
  }
}
$("#mode").onclick = () => action("mode");
$("#login").onclick = () => action("cx-login");
$("#refresh").onclick = () => action("cx-refresh");
$("#models").onchange = (e) => action("cx-model", { model: e.target.value });
$("#send").onclick = async () => {
  const text = $("#prompt").value,
    id = current.id,
    key = draftKey();
  if (text.trim() && (await action("cx-send", { text, image: attachment }))) {
    if (draftKey() === key) setImage(null);
    if (draftKey() === key && $("#prompt").value === text)
      $("#prompt").value = "";
    else if (drafts.get(key) === text) drafts.delete(key);
  }
};
$("#prompt").onkeydown = (e) => {
  if (e.metaKey && e.key === "Enter") $("#send").click();
};
