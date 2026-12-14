const $ = (s) => document.querySelector(s),
  form = $("form");
let current, editing, state;
function openForm(p) {
  editing = p?.id;
  HTMLFormElement.prototype.reset.call(form);
  if (p) {
    $("#webNotes").hidden = state.mode;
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
async function startLogin(add) {
  $("#login").disabled = $("#add").disabled = true;
  try {
    if (add || !current) await gp.send("add-account");
    else await action("cx-login");
  } catch (error) {
    $("#loginStatus").textContent = error.message;
  } finally {
    $("#login").disabled = $("#add").disabled = false;
  }
}
$("#add").onclick = () => startLogin(true);
$("#edit").onclick = () => openForm(current);
$("#cancel").onclick = () => (form.hidden = true);
$("#remove").onclick = () =>
  gp.send("remove", { id: editing }).catch((e) => alert(e.message));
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
      const session = state.sessions[p.id];
      const label =
        p.autoLabel && session?.connected ? session.status : p.label;
      for (const [tag, value] of [
        ["strong", (i < 9 ? "⌘" + (i + 1) + "  " : "") + label],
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
  $("#switchTip").hidden = !current;
  $("#mode").textContent = s.mode ? "ChatGPT Web" : "Atölyeye dön";
  $("#reload").hidden = s.mode;
  display();
  form.hidden = true;
  $("section").hidden = !current;

  draw();
});
setInterval(() => state && draw(), 30000);
const drafts = new Map();
function draftKey() {
  const s = state?.sessions[current?.id];
  return JSON.stringify([current?.folder || "", s?.index]);
}
function summary(s) {
  if (s?.provider) return s.provider + " API";
  if (!s?.connected) return s?.status || "Codex aç";
  return s.limits.length
    ? s.limits
        .slice(0, 2)
        .map((l) => "%" + l.remaining)
        .join(" / ") + " kaldı"
    : "Kota alınamadı";
}
function display() {
  const s = state.sessions[current?.id];
  const welcome = !current || (state.mode && !s?.connected);
  $("main").hidden = !welcome;
  workshop(s, !!(state.mode && current && !welcome));
  $("#threads").hidden = !state.mode || welcome;
  $("#cx").hidden = !state.mode || !current || welcome;
  $("#loginStatus").textContent = s?.signingIn
    ? "Tarayıcıda girişini tamamla. Modellerin burada otomatik yüklenecek."
    : s?.status && s.status !== "ChatGPT ile giriş yap"
      ? s.status
      : "Model seçmek ve projende çalışmak için ChatGPT hesabını bağla.";
  $("#login").textContent = s?.signingIn
    ? "Tarayıcıyı tekrar aç"
    : "ChatGPT ile giriş yap";
  $("#cancelLogin").hidden = !s?.signingIn;
  if (!current || !state.mode || !s?.connected) return;
  $("#notice").textContent =
    s.providerError ||
    s.historyError ||
    (s.handoff
      ? "Devam edersen önceki sohbet metni için paylaşım onayı istenir."
      : "") ||
    (s.device ? "Cihaz izni açık · " + s.device + " · tek yanıt" : "");
  $("#arm").textContent = s.device
    ? "Cihaz iznini kaldır"
    : "Codex’e cihaz izni ver";
  $("#project").textContent = current.folder?.split("/").pop() || "Proje aç";
  $("#project").title = current.folder || "";
  $("#write").disabled = !current.folder || s.busy;
  $("#write").textContent = s.writable ? "Düzenleme açık" : "Salt okunur";
  $("#stop").hidden = !s.busy;
  const chats = $("#chats");
  const locked = !!s.busy || !!s.queue?.length;
  const chatKey = JSON.stringify([current.id, s.titles, s.index, locked]);
  if (chats.dataset.key !== chatKey) {
    chats.dataset.key = chatKey;
    chats.replaceChildren(
      ...s.titles
        .map((title, i) => {
          const item = document.createElement("button");
          item.textContent = item.title = title;
          item.classList.toggle("selected", i === s.index);
          item.disabled = locked;
          item.onclick = () => chat(i);
          return item;
        })
        .reverse(),
    );
  }
  $("#account").textContent = s.status;
  const effort = $("#effort"),
    descriptor = s.models.find((m) => m.id === s.model);
  const levels = descriptor?.efforts || [];
  const labels = {
    none: "Kapalı",
    minimal: "En düşük",
    low: "Düşük",
    medium: "Orta",
    high: "Yüksek",
    xhigh: "Çok yüksek",
    max: "Maksimum",
  };
  const choices = levels.map(
    (l) => new Option(Object.hasOwn(labels, l) ? labels[l] : l, l),
  );
  if (!levels.includes(descriptor?.defaultEffort))
    choices.unshift(
      new Option(levels.length ? "Otomatik" : "Model varsayılanı", ""),
    );
  const signatureLevels = JSON.stringify([levels, descriptor?.defaultEffort]);
  if (effort.dataset.levels !== signatureLevels) {
    effort.replaceChildren(...choices);
    effort.dataset.levels = signatureLevels;
  }
  const saved = s.efforts?.[s.model];
  effort.value = levels.includes(saved)
    ? saved
    : levels.includes(descriptor?.defaultEffort)
      ? descriptor.defaultEffort
      : "";
  effort.disabled = s.busy || !levels.length;
  $("#compact").disabled =
    s.busy ||
    !s.model ||
    !!s.queue?.length ||
    s.messages
      .slice(
        Math.max(
          0,
          s.messages.findLastIndex((m) => m.summary),
        ),
      )
      .filter((m) => m.text && !m.activity && !m.error).length < 2;
  $("#compact").textContent = s.compacting ? "Özetleniyor…" : "Sıkıştır";
  const models = $("#models");
  const options = s.models.length
    ? s.models.map((m) => [m.label, m.id])
    : [
        [
          s.loadingModels ? "Modeller yükleniyor…" : "Model alınamadı · Yenile",
          "",
        ],
      ];
  const signature = JSON.stringify(options);
  if (models.dataset.catalog !== signature) {
    models.replaceChildren(
      ...options.map(([name, id]) => new Option(name, id)),
    );
    models.dataset.catalog = signature;
  }
  models.value = s.model || "";
  models.disabled = s.busy || !s.models.length;
  $("#refresh").textContent =
    !s.models.length && !s.loadingModels ? "Modelleri yeniden yükle" : "Yenile";
  $("#send").disabled = s.busy || !models.value;
  $("#send").hidden = s.busy;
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
    $("#limits").textContent = s.provider
      ? "API · Kota bilgisi sunulmuyor"
      : "Codex kotası alınamadı.";
  showTasks();
  overview();
  const log = $("#log");
  log.dataset.empty = current.folder
    ? "Bu projede ne yapmak istiyorsun?"
    : "Bir proje aç veya sohbet başlat";
  const previous = log.querySelector("details")?.open;
  const cut = s.messages.findLastIndex((m) => m.summary);
  const nodes = s.messages.map((m) => {
    const el = document.createElement("article");
    el.textContent = m.text;
    if (m.summary) {
      el.className = "summary";
      el.dataset.author = "Sohbet özeti";
    } else if (m.user) el.className = "mine";
    else if (m.activity) el.className = "activity";
    else if (m.error) el.className = "answerError";
    else el.dataset.author = m.provider || "ChatGPT";
    return el;
  });
  if (cut > 0) {
    const archive = document.createElement("details"),
      label = document.createElement("summary");
    label.textContent = "Önceki mesajları göster (" + cut + ")";
    archive.open = !!previous;
    archive.append(label, ...nodes.splice(0, cut));
    nodes.unshift(archive);
  }
  log.replaceChildren(...nodes);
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
    if (id !== current?.id) accountOptions();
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
$("#login").onclick = () => startLogin(false);
$("#cancelLogin").onclick = () => action("cx-cancel-login");
$("#refresh").onclick = () => action("cx-refresh");
$("#effort").onchange = (e) =>
  action("cx-effort", { effort: e.target.value || null });
async function compress() {
  if (
    !confirm(
      "Önceki mesajların metni seçili modele özetletilecek. Bu işlem kota kullanır. Eski mesajların yerel kopyası korunur. Devam edilsin mi?",
    )
  )
    return false;
  return action("cx-compact");
}
$("#compact").onclick = compress;
$("#models").onchange = (e) => action("cx-model", { model: e.target.value });
$("#send").onclick = async () => {
  const text = $("#prompt").value,
    id = current.id,
    key = draftKey();
  if (
    text.trim() &&
    (await (text.trim() === "/compact"
      ? compress()
      : action("cx-send", { text, image: attachment })))
  ) {
    if (draftKey() === key) setImage(null);
    if (draftKey() === key && $("#prompt").value === text)
      $("#prompt").value = "";
    else if (drafts.get(key) === text) drafts.delete(key);
  }
};
$("#prompt").onkeydown = (e) => {
  if (e.metaKey && e.key === "Enter") $("#send").click();
};
