const panels = ["terms", "git", "files", "device", "web", "tasks"],
  terminals = new Map();
let panel,
  version = 0,
  timer,
  devices = [],
  tab;
function resetPanel(next) {
  if (current?.id !== next.active) {
    $("#url").value = "http://localhost:3000";
    $("#find").value = "";
    if ($("#accounts").open) $("#accounts").close();
  }

  if (
    current?.id !== next.active ||
    !next.mode ||
    current?.folder !== next.profiles.find((p) => p.id === next.active)?.folder
  )
    setImage(null);
  for (const [key, t] of terminals) {
    if (!next.profiles.some((p) => p.id === t.id && p.folder === t.folder)) {
      t.dispose();
      terminals.delete(key);
    }
  }
  if (
    current?.id !== next.active ||
    current?.folder !==
      next.profiles.find((p) => p.id === next.active)?.folder ||
    !next.mode
  )
    hide();
}
function hide() {
  if (panel === "web") browserAction("close");
  closeEditor();
  $("#prompts").value = "";
  splitTab = null;
  version++;
  clearTimeout(timer);
  panel = null;
  $("#cx").classList.remove("docked");
  $("#panel").hidden = true;
  $("#message").value = "";
  $("#diff").textContent = "";
  $("#source").textContent = "";
  $("#tree").replaceChildren();
  $("#shot").hidden = true;
  $("#shot").removeAttribute("src");
}
function error(e) {
  $("#problem").textContent = e.message || String(e);
}
function work(kind, op, data = {}) {
  return gp.send("work", { id: current.id, kind, op, ...data });
}
function openPanel(b) {
  hide();
  panel = b.dataset.open;
  $("#problem").textContent = "";
  $("#caption").textContent = b.textContent;
  $("#panel").hidden = false;
  $("#cx").classList.add("docked");
  for (const k of panels) $("#" + k).hidden = panel !== k;
  $("#tabs").hidden = panel !== "terms";
  if (panel === "terms")
    showTab([...terminals].find(([, t]) => t.id === current.id)?.[0]);
  if (panel === "tasks") showTasks();
  if (panel === "web") browserAction("open");
  if (panel === "files") files("");
  if (panel === "git") git("status");
  if (panel === "device") device("list");
}
for (const b of document.querySelectorAll("[data-open]"))
  b.onclick = () => openPanel(b);
$("#hide").onclick = hide;
$("#project").onclick = () =>
  gp.send("folder", { id: current.id }).catch((e) => alert(e.message));
$("#write").onclick = () => action("cx-write");
$("#stop").onclick = () => action("cx-stop");
function chat(index) {
  action("cx-thread", { index });
}
$("#newchat").onclick = () => chat(-1);
$("#chats").onchange = (e) => chat(Number(e.target.value));
let splitTab;
$("#split").onclick = () => {
  if (splitTab) {
    splitTab = null;
    showTab(tab);
  } else {
    splitTab = tab;
    showTab();
  }
};
function showTab(key) {
  if (!key) {
    key = crypto.randomUUID();
    const id = current.id,
      folder = current.folder;
    const node = document.createElement("div");
    node.className = "screen";
    $("#terms").append(node);
    const term = new Terminal({
      scrollback: 5000,
      fontSize: 13,
      fontFamily: "Menlo, monospace",
      cursorBlink: true,
      theme: { background: "#101418", foreground: "#e6eff2" },
    });
    const fit = new FitAddon.FitAddon();
    term.loadAddon(fit);
    term.open(node);
    const send = (op, data = {}) =>
      gp.send("work", { id, kind: "term", op, tab: key, ...data }).catch(error);
    term.onData((text) => send("input", { text }));
    term.onResize((size) => send("resize", size));
    const observer = new ResizeObserver(() => {
      if (node.clientWidth && node.clientHeight) fit.fit();
    });
    observer.observe(node);
    terminals.set(key, {
      id,
      folder,
      node,
      term,
      fit,
      dispose() {
        observer.disconnect();
        term.dispose();
        node.remove();
      },
    });
    send("start");
  }
  tab = key;
  const list = [];
  for (const [k, t] of terminals) {
    t.node.hidden = k !== key && k !== splitTab;
    if (t.id === current.id)
      list.push(new Option("Shell " + (list.length + 1), k, false, k === key));
  }
  $("#tabsList").replaceChildren(...list);
  const t = terminals.get(tab);
  t.fit.fit();
  t.term.focus();
}
gp.terminal((id, key, text) => {
  const t = terminals.get(key);
  if (t?.id !== id) return;
  if (text !== null) return t.term.write(text);
  if (splitTab === key) splitTab = null;
  t.dispose();
  terminals.delete(key);
  if (tab === key && panel === "terms" && current?.id === id) {
    const next = [...terminals].find(([, t]) => t.id === id);
    if (next) showTab(next[0]);
    else hide();
  }
});
$("#plus").onclick = () => showTab();
$("#kill").onclick = () => work("term", "close", { tab }).catch(error);
$("#tabsList").onchange = (e) => showTab(e.target.value);
document.addEventListener("keydown", (e) => {
  if (state?.mode && current && e.ctrlKey && e.code === "Backquote") {
    e.preventDefault();
    if (panel === "terms") hide();
    else $('[data-open="terms"]').click();
  }
});
async function files(file) {
  const v = ++version;
  try {
    const r = await work("file", "read", { file });
    if (v !== version) return;
    $("#problem").textContent = "";
    $("#source").textContent = r.text || "";
    if (r.entries)
      $("#tree").replaceChildren(
        ...r.entries.map((entry) => {
          const b = document.createElement("button");
          b.textContent = (entry.dir ? "▸ " : "") + entry.name;
          b.onclick = () => files(entry.file);
          return b;
        }),
      );
    else editSource(file, r.text);
  } catch (e) {
    if (v === version) error(e);
  }
}
$("#root").onclick = () => {
  closeEditor();
  files("");
};
async function git(op) {
  const v = ++version;
  $("#problem").textContent = "";
  $("#diff").textContent = "…";
  try {
    const text = await work("git", op, {
      branch: $("#branch").value,
      message: $("#message").value,
    });
    if (v === version) $("#diff").textContent = text;
  } catch (e) {
    if (v === version) error(e);
  }
}
for (const b of document.querySelectorAll("[data-git]"))
  b.onclick = () => git(b.dataset.git);
const shot = $("#shot"),
  selector = $("#devices");
function preview() {
  const v = ++version;
  clearTimeout(timer);
  const index = selector.selectedIndex,
    d = devices[index];
  $("[data-device=shutdown]").disabled = !!d?.physical;
  shot.hidden = true;
  $("#android").hidden = !d?.on || d.kind !== "android";
  $("#ios").hidden = !d?.on || d.kind !== "ios";
  if (!d?.on) return;
  async function frame() {
    if (v !== version) return;
    try {
      const src = await work("device", "screen", { index });
      if (v !== version) return;
      shot.src = src;
      shot.hidden = false;
      timer = setTimeout(frame, 900);
    } catch (e) {
      if (v === version) error(e);
    }
  }
  frame();
}
async function device(op, extra = {}) {
  const v = version;
  $("#problem").textContent = "";
  try {
    const index = selector.selectedIndex;
    if (op !== "list") {
      await work("device", op, { index, ...extra });
      if (!["boot", "shutdown"].includes(op) || v !== version) return;
      $("#warnings").textContent = "Cihaz hazır olduğunda Yenile’ye bas.";
    }
    const result = await work("device", "list");
    if (v !== version) return;
    const prev = devices[index];
    devices = result.devices;
    selector.replaceChildren(
      ...devices.map((d, i) => new Option((d.on ? "● " : "○ ") + d.label, i)),
    );
    const selected = devices.findIndex(
      (d) => d.kind === prev?.kind && d.label === prev.label,
    );
    if (selected >= 0) selector.selectedIndex = selected;
    $("#warnings").textContent =
      result.warnings.join(" · ") ||
      (!devices.length ? "Xcode veya Android Studio’da cihaz oluştur." : "");
    preview();
  } catch (e) {
    if (v === version) error(e);
  }
}
selector.onchange = preview;
for (const b of document.querySelectorAll("[data-device]"))
  b.onclick = () => device(b.dataset.device);
let start;
const point = (e) => [
  Math.floor((e.offsetX * shot.naturalWidth) / shot.clientWidth),
  Math.floor((e.offsetY * shot.naturalHeight) / shot.clientHeight),
];
shot.onpointerdown = (e) => {
  start = point(e);
};
shot.onpointerup = (e) => {
  if (!start || !devices[selector.selectedIndex]?.on) return;
  const end = point(e);
  device("gesture", {
    scale: $("#scale").value,
    points:
      Math.hypot(end[0] - start[0], end[1] - start[1]) > 12
        ? [...start, ...end]
        : start,
  });
  start = null;
};
let attachment = null;
function setImage(url) {
  if (url && url.length > 12000000) return alert("Görsel çok büyük");
  attachment = url;
  $("#discard").hidden = !url;
  $("#attach").textContent = url ? "Görsel eklendi ✓" : "Görsel ekle";
}
$("#attach").onclick = () => $("#upload").click();
$("#discard").onclick = () => setImage(null);
$("#capture").onclick = () => {
  if (!shot.hidden) setImage(shot.src);
};
$("#upload").onchange = (e) => {
  const input = e.target,
    file = input.files[0];
  if (!file) return;
  input.value = "";
  if (
    file.size > 8500000 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    return alert("8 MB altında PNG, JPEG veya WebP seç");
  const id = current.id,
    index = state.sessions[id].index;
  const reader = new FileReader();
  reader.onload = () => {
    if (current?.id === id && state.sessions[id].index === index)
      setImage(reader.result);
  };
  reader.readAsDataURL(file);
};
function insert(text) {
  if (!text) return;
  $("#prompt").value += "\n" + text + "\n";
  $("#prompt").focus();
}
$("#include").onclick = () => insert(editingFile ? editor.getValue() : "");
$("#quote").onclick = () => insert(terminals.get(tab)?.term.getSelection());
$("#arm").onclick = () =>
  gp
    .send("arm", { id: current.id, index: selector.selectedIndex })
    .catch(error);
const pairing = $("#pairing");
$("#phone").onclick = async () => {
  if (panel === "web") hide();
  const hosts = await gp.send("networks", { id: current.id });
  $("#hosts").replaceChildren(...hosts.map((h) => new Option(h, h)));
  if (!hosts.length)
    $("#pairStatus").textContent = "Özel ağ veya VPN adresi bulunamadı.";
  $("#pair").disabled = !hosts.length;
  pairing.showModal();
};
$("#dismiss").onclick = () => pairing.close();
$("#pair").onclick = async () => {
  $("#pair").disabled = true;
  try {
    const { qr, fingerprint } = await gp.send("pair", {
      id: current.id,
      host: $("#hosts").value,
    });
    $("#qr").src = qr;
    $("#qr").hidden = false;
    $("#pairStatus").textContent =
      "QR kodu 2 dakika geçerli. Sertifika uyarısı alırsan bağlanmadan önce SHA-256 parmak izini karşılaştır.";
    $("#cert").textContent = fingerprint;
    $("#phone").textContent = "QR hazır";
  } catch (e) {
    $("#pairStatus").textContent = e.message;
  } finally {
    $("#pair").disabled = false;
  }
};
$("#unlink").onclick = () => gp.send("disconnect", { id: current.id });
gp.phone((value) => {
  $("#qr").hidden = true;
  $("#qr").removeAttribute("src");
  $("#phone").textContent = value === "connected" ? "Telefon bağlı" : "Telefon";
  $("#pairStatus").textContent =
    value === "connected"
      ? "Telefon bağlandı. Oturum 1 saat sonra kapanır."
      : "Bağlantı kapalı.";
  $("#cert").textContent = "";
});
