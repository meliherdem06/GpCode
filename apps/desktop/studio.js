const sessionState = () => state.sessions[current.id];
function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function button(label, fn) {
  const b = element("button", label);
  b.onclick = fn;
  return b;
}
function applyTheme() {
  document.body.className = $("#theme").value;
  for (const t of terminals.values()) t.term.options.theme = shellTheme();
  document.body.style.setProperty("--size", $("#size").value + "px");
  localStorage.setItem("atelier-theme", $("#theme").value);
  localStorage.setItem("size", $("#size").value);
  if (editor)
    editor.setTheme(
      "ace/theme/" +
        (document.body.classList.contains("day") ? "chrome" : "tomorrow_night"),
    );
}
let editor, editingFile, baseText, changeSet, questionKey;
new ResizeObserver(() => editor?.resize()).observe($("#code"));
$("#theme").value = localStorage.getItem("atelier-theme") || "day";
$("#size").value = localStorage.getItem("size") || 14;
$("#theme").onchange = $("#size").oninput = applyTheme;
applyTheme();
const updateNotice = button("", () => gp.send("updates", { op: "menu" }));
updateNotice.hidden = true;
$("#release").closest("details").before(updateNotice);
const downloadBar = document.createElement("progress");
downloadBar.max = 100;
downloadBar.setAttribute("aria-label", "Güncelleme ilerlemesi");
downloadBar.style.cssText = "width:100%;display:none";
updateNotice.after(downloadBar);
gp.upgrade(({ msg, ready, next, failed, phase, percent, transferred, total }) => {
  const active = ["checking","preparing","downloading","installing"].includes(phase);
  downloadBar.style.display = active ? "block" : "none";
  if (Number.isFinite(percent)) downloadBar.value = percent;
  else downloadBar.removeAttribute("value");
  if (total) msg += " · " + (transferred / 1e6).toFixed(1) + " / " + (total / 1e6).toFixed(1) + " MB";
  updateNotice.hidden = !next && !failed && !active;
  updateNotice.textContent = (next ? "GpCode " + next + " · " : "") + (ready ? "Yükle" : msg);
  updateNotice.title = msg;
  $("#release").textContent = msg;
  $("#install").hidden = !ready;
  $("#check").disabled = ready || phase === "installing";

});
$("#install").onclick = () => gp.send("updates", { op: "install" });
async function betaSetting(op) {
  const toggle=$("#beta-toggle");
  toggle.disabled=true;
  try {
    const info=await gp.send("updates",{op:"beta-"+op});
    $("#beta-panel").hidden=!info?.available;
    toggle.checked=!!info?.enabled;
    $("#beta-show").hidden=$("#beta-check").hidden=!toggle.checked;
    if(info?.blocked)$("#release").textContent="Güncelleme işlemi bitince tekrar dene.";
  } catch { $("#release").textContent="Beta ayarı okunamadı."; }
  finally { toggle.disabled=false; }
}
$("#beta-toggle").onchange=e=>betaSetting(e.target.checked?"on":"off");
$("#beta-check").onclick=()=>betaSetting("check");
$("#beta-show").onclick=()=>betaSetting("show");
betaSetting("state");
$("#check").onclick = () => gp.send("updates", { op: "menu" });
$("#releases").onclick = () => gp.send("updates", { op: "releases" });
$("#about").onclick = () => gp.send("about").catch(error);
function overview() {
  if (!$("#accounts").open) return;
  const select = $("#routeModel"),
    selected = select.value || sessionState()?.model;
  const models = [
    ...new Set(
      Object.values(state.sessions).flatMap((s) => s.models.map((m) => m.id)),
    ),
  ];
  select.replaceChildren(
    ...models.map((m) => new Option(m, m, false, m === selected)),
  );
  const model = select.value;
  const rows = rankAccounts(state.profiles, state.sessions, model);
  $("#rows").replaceChildren(
    ...rows.map(({ p, s, eligible, supported, score }, i) => {
      const row = document.createElement("article");
      row.append(
        element(
          "b",
          p.label +
            (eligible && i === 0 ? " · Önerilen" : "") +
            (current.id === p.id ? " · Etkin" : ""),
        ),
      );
      row.append(
        element(
          "small",
          !s?.connected
            ? s?.status || "Bağlanıyor"
            : !supported
              ? "Model kullanılamıyor"
              : s.busy
                ? "Çalışıyor"
                : score === null
                  ? "Güncel kota yok"
                  : "Kullanılabilir",
        ),
      );
      for (const l of s?.limits || [])
        row.append(
          element(
            "small",
            [
              l.name,
              l.minutes ? l.minutes + " dk" : "",
              "%" + l.remaining + " kaldı",
              l.reset ? new Date(l.reset).toLocaleString("tr-TR") : "",
            ]
              .filter(Boolean)
              .join(" · "),
          ),
        );
      if (!s?.connected) {
        row.append(
          button("Profili aç", () => {
            $("#accounts").close();
            gp.send("select", p);
          }),
        );
        return row;
      }
      if (supported && !s.busy) {
        const move = async (copy) => {
          try {
            await gp.send("move", {
              id: current.id,
              target: p.id,
              model,
              copy,
            });
            $("#accounts").close();
          } catch (e) {
            alert(e.message);
          }
        };
        row.append(
          button(p.id === current.id ? "Modeli seç" : "Bu hesaba geç", () =>
            move(false),
          ),
        );
      }
      return row;
    }),
  );
}
$("#overview").onclick = () => {
  if (panel === "web") hide();
  $("#routeModel").replaceChildren();
  $("#accounts").showModal();
  overview();
  gp.send("loadAccounts", { id: current.id });
};
$("#done").onclick = () => $("#accounts").close();
$("#routeModel").onchange = overview;
function showTasks() {
  const s = sessionState(),
    queue = s.queue || [],
    jobs = s.jobs || [];
  $("#taskLabel").textContent =
    "Görevler" + (queue.length ? " " + queue.length : "");
  $("#plan").classList.toggle("selected", !!s.plan);
  $("#plan").textContent = s.plan ? "Plan açık" : "Plan";
  $("#plan").disabled = !!s.busy || !!queue.length;
  $("#write").disabled ||= !!s.plan || !!queue.length;
  $("#newchat").disabled = !!s.busy || !!queue.length;
  $("#queue").disabled = !s.connected;
  const q = s.question,
    key = current.id + ":" + q?.id;
  if (key !== questionKey) {
    questionKey = key;
    const node = $("#questions");
    node.hidden = !q;
    node.replaceChildren();
    if (q) {
      const fields = q.questions.map((item) => {
        const input = document.createElement("input");
        if (item.isSecret) input.type = "password";
        node.append(element("strong", item.question), input);
        for (const option of item.options || [])
          node.append(button(option.label, () => (input.value = option.label)));
        return input;
      });
      node.append(
        button("Yanıtla", () =>
          action("cx-reply", { answers: fields.map((f) => f.value) }),
        ),
      );
    }
  }
  if (panel !== "tasks") return;
  $("#pause").textContent = s.paused ? "Devam et" : "Duraklat";
  $("#steps").replaceChildren(
    ...(s.steps || []).map((step) =>
      element("p", step.status + " · " + step.step),
    ),
  );
  $("#queued").replaceChildren(
    ...queue.map((task, i) => {
      const el = element("article", task.text);
      el.append(button("Çıkar", () => action("cx-remove", { index: i })));
      return el;
    }),
  );
  $("#parallel").disabled =
    !s.connected || jobs.some((j) => j.status === "running");
  $("#jobs").replaceChildren(
    ...jobs.map((j, i) => {
      const row = element("article", j.prompt);
      row.append(element("small", j.status), element("pre", j.text));
      if (j.status === "running")
        row.append(button("Durdur", () => action("cx-cancel", { index: i })));
      else row.append(button("Taslağa ekle", () => insert(j.text)));
      return row;
    }),
  );
}
$("#plan").onclick = () => action("cx-plan");
$("#pause").onclick = () => action("cx-pause");
$("#parallel").onclick = () =>
  action("cx-parallel", {
    prompts: $("#prompts")
      .value.split("\n")
      .map((x) => x.trim())
      .filter(Boolean),
  });
$("#queue").onclick = async () => {
  const text = $("#prompt").value,
    key = draftKey();
  if (attachment) return alert("Kuyruğa yalnızca metin eklenir.");
  if (
    text.trim() &&
    (await action("cx-queue", { text })) &&
    key === draftKey() &&
    $("#prompt").value === text
  )
    $("#prompt").value = "";
};
let recording = null;
$("#language").value = localStorage.getItem("dictationLocale") || "tr-TR";
$("#language").onchange = (e) =>
  localStorage.setItem("dictationLocale", e.target.value);
function resetVoice(text = "") {
  recording = null;
  $("#voice").textContent = "Dikte";
  $("#voice").disabled = false;
  $("#speechText").textContent = text;
  $("#listening").hidden = !text;
  $("#cancelVoice").textContent = text ? "Kapat" : "İptal";
}
function cancelVoice() {
  if (recording) gp.send("dictate", { op: "cancel", id: recording.id });
  resetVoice();
}
$("#cancelVoice").onclick = cancelVoice;
gp.dictation?.(({ token, event, text }) => {
  if (token !== recording?.token) return;
  if (!state.mode || recording.key !== draftKey()) return cancelVoice();
  if (event === "error") return resetVoice(text);
  if (event === "final") {
    const input = $("#prompt");
    input.value += (input.value && !/\s$/.test(input.value) ? " " : "") + text;
    resetVoice();
    input.focus();
    return;
  }
  $("#speechText").textContent = text || "Dinleniyor…";
});
$("#voice").onclick = async () => {
  const id = current.id;
  $("#prompt").focus();
  if (recording) {
    $("#voice").disabled = true;
    $("#speechText").textContent = "Metin hazırlanıyor…";
    return gp
      .send("dictate", { id, op: "stop", token: recording.token })
      .catch(() => cancelVoice());
  }
  const token = crypto.randomUUID();
  recording = { id, key: draftKey(), token };
  $("#listening").hidden = false;
  $("#speechText").textContent = "Mikrofon hazırlanıyor…";
  $("#cancelVoice").textContent = "İptal";
  $("#voice").textContent = "Durdur";
  try {
    const result = await gp.send("dictate", {
      id,
      op: "start",
      token,
      language: $("#language").value,
      network: $("#appleSpeech").checked,
    });
    if (token === recording?.token && result !== "native")
      resetVoice(
        "Sistem diktesi seçildi. Gerekirse macOS dikte kısayolunu kullanın.",
      );
  } catch {
    if (token === recording?.token) resetVoice("Dikte başlatılamadı.");
  }
};
document.addEventListener("keydown", (e) => {
  if (recording && e.key === "Escape") cancelVoice();
});
function browserAction(op) {
  if (!current) return;
  const { x, y, width, height } = $("#viewport").getBoundingClientRect();
  return gp
    .send("browser", {
      op,
      id: current.id,
      url: $("#url").value,
      query: $("#find").value,
      bounds: { x, y, width, height },
    })
    .catch(error);
}
gp.address((url) => ($("#url").value = url));
$("#find").onkeydown = (e) => {
  if (e.key === "Enter") browserAction("find");
};
$("#visit").onclick = () => browserAction("open");
$("#url").onkeydown = (e) => {
  if (e.key === "Enter") browserAction("open");
};
for (const b of document.querySelectorAll("[data-web]"))
  b.onclick = async () => {
    const img = await browserAction(b.dataset.web);
    if (img && b.dataset.web === "capture") setImage(img);
  };
new ResizeObserver(() => {
  if (panel === "web") browserAction("resize");
}).observe($("#viewport"));
const buffers = new Map();
const bufferKey = (file) =>
  JSON.stringify([current.folder || current.id, file]);
function remember() {
  if (editingFile && editor) {
    if (editor.getValue() !== baseText)
      buffers.set(bufferKey(editingFile), {
        value: editor.getValue(),
        base: baseText,
      });
    else buffers.delete(bufferKey(editingFile));
  }
}
function closeEditor() {
  remember();
  editingFile = null;
  $("#editbox").hidden = true;
  $("#changes").hidden = true;
}
function editSource(file, text) {
  closeEditor();
  editingFile = file;
  $("#editbox").hidden = false;
  if (!editor) {
    ace.config.set("basePath", "../../node_modules/ace-builds/src-min-noconflict");
    editor = ace.edit("code", {
      useWorker: false,
      showPrintMargin: false,
      wrap: true,
      scrollPastEnd: 0.25,
      fontSize: 13,
    });
    editor.renderer.setPadding(14);
    editor.renderer.setScrollMargin(14, 14);
    editor.commands.addCommand({
      name: "save",
      bindKey: { mac: "Command-S", win: "Ctrl-S" },
      exec: () => $("#savefile").click(),
    });
    editor.on("change", () => {
      if (editingFile) drawTabs();
      $("#filename").textContent =
        editingFile + (editor.getValue() !== baseText ? " • Kaydedilmedi" : "");
    });
    applyTheme();
  }
  const buf = buffers.get(bufferKey(file));
  baseText = buf?.base ?? text;
  editor.setValue(buf?.value ?? text, -1);
  $("#filename").textContent = file + (buf ? " • Kaydedilmedi" : "");
  const mode = ace.require("ace/ext/modelist").getModeForPath(file).mode;
  editor.session.setMode(mode);
  editor.resize();
  editor.focus();
  drawTabs();
}
async function fileAction(op) {
  const file = editingFile,
    id = current.id;
  if (!file) return;
  const text = editor.getValue();
  if (op !== "save" && baseText !== text) return error("Önce dosyayı kaydet.");
  const selected = [
    ...document.querySelectorAll("#lineList input:checked"),
  ].map((i) => Number(i.value));
  try {
    const r = await gp.send("editor", {
      op,
      id,
      file,
      base: baseText,
      text,
      selected,
      version: changeSet,
    });
    if (current?.id !== id || file !== editingFile) return;
    $("#problem").textContent = "";
    $("#panelMessage").textContent = "";
    if (op === "save") {
      baseText = text;
      remember();
      $("#filename").textContent = file;
      drawTabs();
      $("#changes").hidden = true;
      return;
    }
    if (op === "read") {
      changeSet = r.version;
      $("#changes").hidden = false;
      $("#lineList").replaceChildren(
        ...r.lines
          .filter((l) => l.sign !== " ")
          .map((l) => {
            const row = element(
              "label",
              l.id + 1 + " " + l.sign + " " + l.value,
            );
            const box = document.createElement("input");
            box.type = "checkbox";
            box.value = l.id;
            row.className = l.sign === "+" ? "plus" : "minus";
            row.prepend(box);
            return row;
          }),
      );
      if (!$("#lineList").children.length)
        $("#lineList").textContent = "Hazırlanmamış değişiklik yok.";
    } else if (r) {
      if (op === "undo") {
        baseText = r.text;
        editor.setValue(r.text, -1);
        remember();
      }
      await fileAction("read");
    }
  } catch (e) {
    error(e);
  }
}
$("#savefile").onclick = () => fileAction("save");
$("#undoedit").onclick = () => editor.undo();
$("#lines").onclick = () => fileAction("read");
$("#stageLines").onclick = () => fileAction("stage");
$("#undoLines").onclick = () => fileAction("undo");
gp.send("ready");
