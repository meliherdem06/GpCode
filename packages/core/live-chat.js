// Keep the current transcript mounted while replies arrive. History is instant.
const renderConversation = (() => {
  let key,
    cut,
    rows = [],
    frame = 0,
    wasBusy = false,
    log;
  const status = document.createElement("div");
  status.className = "liveStatus";
  status.setAttribute("role", "status");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const nearBottom = () =>
    log.scrollHeight - log.scrollTop - log.clientHeight < 48;
  function tick() {
    frame = 0;
    const stick = nearBottom();
    const row = rows.at(-1);
    if (!row || row.shown >= row.text.length) return;
    const left = row.text.length - row.shown;
    let end = Math.min(
      row.text.length,
      row.shown + Math.max(2, Math.ceil(left / 14)),
    );
    if (/[\uD800-\uDBFF]/.test(row.text[end - 1]) && end < row.text.length)
      end++;
    row.node.firstChild.appendData(row.text.slice(row.shown, end));
    row.shown = end;
    if (stick) log.scrollTop = log.scrollHeight;
    if (end < row.text.length) frame = requestAnimationFrame(tick);
    else row.node.classList.remove("typing");
  }
  return (element, identity, s) => {
    log = element;
    const archiveEnd = s.messages.findLastIndex((m) => m.summary);
    const reset =
      key !== identity || cut !== archiveEnd || rows.length > s.messages.length;
    const stick = reset || nearBottom() || (!wasBusy && s.busy);
    if (reset) {
      cancelAnimationFrame(frame);
      frame = 0;
      key = identity;
      cut = archiveEnd;
      rows = [];
      wasBusy = false;
      log.replaceChildren();
      if (cut > 0) {
        const archive = document.createElement("details"),
          label = document.createElement("summary");
        label.textContent = "Önceki mesajları göster (" + cut + ")";
        archive.append(label);
        log.append(archive);
      }
    }
    if (s.busy) {
      const label = s.compacting
        ? "Sohbet sıkıştırılıyor…"
        : s.question
          ? "Yanıtın bekleniyor…"
          : s.progress || "Düşünülüyor…";
      if (status.textContent !== label) status.textContent = label;
      if (!status.isConnected) log.append(status);
    } else status.remove();
    s.messages.forEach((m, i) => {
      let row = rows[i];
      const assistant = !(m.user || m.activity || m.error || m.summary);
      if (!row) {
        const node = document.createElement("article");
        node.append(document.createTextNode(""));
        if (m.summary) {
          node.className = "summary";
          node.dataset.author = "Sohbet özeti";
        } else if (m.user) node.className = "mine";
        else if (m.activity) node.className = "activity";
        else if (m.error) node.className = "answerError";
        else node.dataset.author = m.provider || "ChatGPT";
        if (i < cut) log.firstChild.append(node);
        else log.insertBefore(node, s.busy ? status : null);
        row = rows[i] = { node, text: "", shown: 0 };
      }
      const text = m.text || "";
      const animate =
        assistant &&
        i === s.messages.length - 1 &&
        !reset &&
        !reduced.matches &&
        (s.busy || wasBusy || row.shown < row.text.length) &&
        text.startsWith(row.text);
      if (row.text === text && row.shown === text.length) return;
      row.text = text;
      if (animate && row.shown < text.length) {
        row.node.classList.add("typing");
        if (!frame) frame = requestAnimationFrame(tick);
      } else {
        row.node.firstChild.data = text;
        row.shown = text.length;
        row.node.classList.remove("typing");
      }
    });
    wasBusy = s.busy;
    if (stick) log.scrollTop = log.scrollHeight;
  };
})();
