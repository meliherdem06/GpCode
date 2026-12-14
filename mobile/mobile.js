const $ = (id) => document.getElementById(id);
let token = location.hash.slice(1) || sessionStorage.getItem("session"),
  state,
  requesting = false,
  timer;
async function call(path, data) {
  const r = await fetch(path, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
  if (!r.ok)
    throw Error(
      r.status === 409
        ? "Mac’teki durum değişti"
        : r.status === 403
          ? "Mac’ten yeniden eşleştir"
          : "İşlem yapılamadı",
    );
  return r.json();
}
function draw(s) {
  $("status").textContent = s.busy ? "Yanıt hazırlanıyor" : "Bağlandı";
  $("info").textContent = s.locked
    ? "Mac’te düzenlemeyi ve cihaz iznini kapat."
    : "";
  for (const id of ["threads", "models", "add"])
    $(id).disabled = s.busy || s.locked;
  $("plan").textContent = s.plan ? "Plan açık" : "Plan";
  $("plan").disabled = s.locked || s.busy || !!s.queue?.length;
  $("queue").disabled = s.locked;
  $("pause").textContent = s.paused ? "Devam" : "Duraklat";
  $("pause").disabled = s.locked || !s.queue?.length;
  $("stats").textContent =
    "Kuyruk " + (s.queue?.length || 0) + " · Ajanlar " + (s.jobs?.length || 0);
  $("steps").textContent = [
    ...(s.steps || []).map((x) => x.status + " · " + x.step),
    ...(s.queue || []).map((x) => x.text),
    ...(s.jobs || []).map((x) => x.status + " · " + x.prompt + "\n" + x.text),
  ].join("\n");
  if (s.needsReply)
    $("info").textContent = "Mac’te yanıt bekleyen plan sorusu var.";
  $("send").disabled = s.locked;
  $("send").textContent = s.busy ? "Durdur" : "Gönder";
  $("limits").textContent =
    s.limits.map((l) => "%" + l.remaining).join(" / ") +
    (s.limits.length ? " kaldı" : "");
  if (JSON.stringify(state?.titles) !== JSON.stringify(s.titles))
    $("threads").replaceChildren(...s.titles.map((t, i) => new Option(t, i)));
  $("threads").value = s.index;
  if (JSON.stringify(state?.models) !== JSON.stringify(s.models))
    $("models").replaceChildren(
      ...s.models.map((m) => new Option(m.label, m.id)),
    );
  $("models").value = s.model;
  const log = $("messages");
  if (state?.index !== s.index) $("text").value = "";
  if (JSON.stringify(state?.messages) !== JSON.stringify(s.messages)) {
    const bottom =
      state?.index !== s.index ||
      log.scrollHeight - log.clientHeight - log.scrollTop < 80;
    log.replaceChildren(
      ...s.messages.map((m) => {
        const e = document.createElement("article");
        e.textContent = m.text;
        if (m.user) e.className = "mine";
        return e;
      }),
    );
    if (bottom) log.scrollTop = log.scrollHeight;
  }
  state = s;
  $("status").title = s.model;
  document.querySelector("main").hidden = false;
}
async function sync(op = "state", model) {
  if (requesting) {
    $("info").textContent = "İşlem sürüyor. Tekrar dene.";
    return;
  }
  requesting = true;
  clearTimeout(timer);
  const text = $("text").value;
  try {
    draw(
      await call("/api", {
        op,
        index: state?.index,
        model,
        target: op === "chat" ? model : undefined,
        text: ["send", "queue"].includes(op) ? text : undefined,
      }),
    );
    if (["send", "queue"].includes(op) && text === $("text").value)
      $("text").value = "";
  } catch (e) {
    $("status").textContent = e.message;
    if (op === "state") document.querySelector("main").hidden = true;
  } finally {
    requesting = false;
    timer = setTimeout(() => sync(), state?.busy ? 850 : 2500);
  }
}
for (const op of ["plan", "pause", "queue"]) $(op).onclick = () => sync(op);
$("add").onclick = () => sync("chat", -1);
$("threads").onchange = (e) => sync("chat", Number(e.target.value));
$("models").onchange = (e) => sync("model", e.target.value);
$("send").onclick = () => sync(state.busy ? "stop" : "send");
async function start() {
  if (location.hash) {
    history.replaceState(null, "", "/");
    token = (await call("/pair", {})).session;
    sessionStorage.setItem("session", token);
  }
  if (!token) throw Error("Mac’teki QR kodu tara");
  sync();
}
start().catch((e) => ($("status").textContent = e.message));
