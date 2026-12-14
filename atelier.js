let workspaceKey,
  fileRequest = 0;
const openFiles = new Set();
function shellTheme() {
  return document.body.classList.contains("day")
    ? {
        background: "#fafbfc",
        foreground: "#1d2534",
        cursor: "#315cee",
        selectionBackground: "#c6d6ff",
      }
    : { background: "#101418", foreground: "#e6eff2", cursor: "#8ee8c8" };
}
function toggleShell(show = $("#terminalDock").hidden) {
  $("#terminalDock").hidden = !show;
  $("#tabs").hidden = false;
  if (!show) return;
  const id = current.folder || current.id;
  const key =
    terminals.get(tab)?.id === id
      ? tab
      : [...terminals].find(([, t]) => t.id === id)?.[0];
  showTab(key);
}
function accountOptions() {
  const select = $("#accountPick");
  const accounts = state.profiles.map((p) => {
    const session = state.sessions[p.id];
    const label = p.autoLabel && session?.connected ? session.status : p.label;
    return [p.id, (session?.provider || "GPT") + " · " + label];
  });
  const signature = JSON.stringify(accounts);
  if (select.dataset.key !== signature) {
    select.dataset.key = signature;
    select.replaceChildren(
      ...accounts.map(([id, name]) => new Option(name, id)),
    );
  }
  select.value = current?.id || "";
}
$("#accountPick").onchange = async (e) => {
  const id = e.target.value;
  e.target.value = current.id;
  await gp.send("select", { id }).catch(error);
};
function workshop(s, visible) {
  document.body.toggleAttribute("data-workshop", visible);
  for (const id of ["desk", "topbar", "explorer"])
    $("#" + id).hidden = !visible;
  $("#mode").hidden = !!current?.provider && state.mode;
  const key = current?.folder || current?.id;
  if (workspaceKey !== key) {
    workspaceKey = key;
    fileRequest++;
    editingFile = null;
    $("#editbox").hidden = true;
    $("#terminalDock").hidden = true;
    $("#panelMessage").textContent = "";
    $("#tree").replaceChildren();
    splitTab = null;
    openFiles.clear();
    drawTabs();
    $("#desk").dataset.loaded = "";
  }
  if (!visible) return;
  accountOptions();
  $("#threadName").textContent = s.titles[s.index] || "Sohbet";
  $("#newThread").disabled = s.busy || !!s.queue?.length;
  $("#providerName").textContent = s.provider || "ChatGPT";
  for (const id of ["plan", "queue", "arm", "write", "phone", "taskLabel"])
    $("#" + id).hidden = !!s.provider;
  $("#emptyTitle").textContent = current.folder ? "Dosya seç" : "Bir proje aç";
  $("#emptyText").textContent = current.folder
    ? "Soldaki dosyalara tıklayarak düzenlemeye başla."
    : "Klasör, terminal ve sohbet tüm hesaplarda açık kalır.";
  $("#pickProject").textContent = current.folder
    ? "Proje değiştir"
    : "Klasör seç";
  if (!$("#desk").dataset.loaded) {
    $("#desk").dataset.loaded = "1";
    if (current.folder) {
      files("");
      toggleShell(true);
      $("#prompt").focus();
    } else $("#tree").textContent = "Henüz klasör seçilmedi.";
  }
}
$("#newThread").onclick = () => chat(-1);
$("#pickProject").onclick = () => $("#project").click();
$("#root").onclick = () => files("");
async function files(file) {
  if (!current.folder) return $("#project").click();
  const request = ++fileRequest;
  const key = workspaceKey;
  if (panel) hide();
  try {
    const r = await work("file", "read", { file });
    if (key !== workspaceKey || request !== fileRequest) return;
    $("#panelMessage").textContent = "";
    if (r.entries) {
      const entries = r.entries.sort(
        (a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name),
      );
      const buttons = entries.map((entry) => {
        const node = button(entry.name, () => files(entry.file));
        node.className = entry.dir ? "directory" : "sourceFile";
        node.title = entry.file;
        node.dataset.file = entry.file;
        return node;
      });
      if (file)
        buttons.unshift(
          button("← " + file, () =>
            files(file.split("/").slice(0, -1).join("/")),
          ),
        );
      $("#tree").replaceChildren(...buttons);
    } else {
      openFiles.add(file);
      editSource(file, r.text);
    }
    drawTabs();
  } catch (e) {
    if (request === fileRequest) error(e);
  }
}
function drawTabs() {
  $("#emptyEditor").hidden = !!editingFile;
  $("#fileTabs").hidden = !openFiles.size;
  $("#fileTabs").replaceChildren(
    ...[...openFiles].map((file) => {
      const active = editingFile === file;
      const dirty =
        active && editor
          ? editor.getValue() !== baseText
          : buffers.has(bufferKey(file));
      const el = element("div", "");
      const label = button(file.split("/").pop() + (dirty ? " •" : ""), () =>
        files(file),
      );
      label.title = file;
      el.classList.toggle("active", active);
      const close = button("×", () => {
        if (dirty && !confirm("Kaydedilmemiş değişiklikler silinsin mi?"))
          return;
        if (active) closeEditor();
        openFiles.delete(file);
        buffers.delete(bufferKey(file));
        drawTabs();
        if (active && openFiles.size) files([...openFiles].at(-1));
      });
      close.title = "Sekmeyi kapat";
      el.append(label, close);
      return el;
    }),
  );
  for (const item of document.querySelectorAll("#tree [data-file]"))
    item.classList.toggle("selected", item.dataset.file === editingFile);
}
new ResizeObserver(() => editor?.resize()).observe($("#code"));
$("#apiAdd").onclick = () => {
  if (panel === "web") hide();
  $("#apiError").textContent = "";
  $("#apiDialog").showModal();
};
$("#apiCancel").onclick = () => $("#apiDialog").close();
$("#apiDialog").onclose = () => ($("#apiKey").value = "");
$("#apiSave").onclick = async () => {
  $("#apiSave").disabled = true;
  $("#apiError").textContent = "Modeller doğrulanıyor…";
  try {
    await gp.send("add-api", {
      label: $("#apiLabel").value,
      provider: $("#apiProvider").value,
      key: $("#apiKey").value,
    });
    $("#apiDialog").close();
    $("#apiLabel").value = "";
  } catch (e) {
    $("#apiError").textContent = e.message;
  } finally {
    $("#apiSave").disabled = false;
  }
};
$("#panelMessage").onclick = () => ($("#panelMessage").textContent = "");
