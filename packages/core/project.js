const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
const projectId = (folder) => "project-" + hash(folder);
const context = (messages) =>
  messages
    .slice(
      Math.max(
        0,
        messages.findLastIndex((m) => m.summary),
      ),
    )
    .filter((m) => m.text && !m.activity && !m.error)
    .map((m) => ({
      role: m.user || m.summary ? "user" : "assistant",
      text: m.summary ? "Önceki konuşmanın özeti:\n" + m.text : m.text,
    }));

// A folder has one local transcript. Provider sessions and tokens never move.
class Project {
  constructor(root, folder) {
    this.folder = folder;
    this.dir = path.join(root, "projects", projectId(folder || ""));
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    this.file = path.join(this.dir, "chats.json");
  }
  detach() {
    if (!this.active) return;
    this.active.persist();
    this.active.history = null;
    this.active = null;
  }
  attach(c) {
    if (this.active === c && c.history === this) return;
    if (c.folder !== this.folder || !c.identity)
      throw Error("Proje kimliği uyuşmuyor");
    const key = hash(JSON.stringify([c.home, c.identity]));
    this.detach();
    let data = { chats: [], index: 0, models: {} };
    if (fs.existsSync(this.file))
      data = JSON.parse(fs.readFileSync(this.file, "utf8"));
    if (!data.chats.length) {
      data.chats = c.chats.map((chat) => ({ ...chat, owner: key }));
      data.index = c.state.index;
      data.chats[data.index] = {
        thread: c.thread,
        messages: c.state.messages,
        owner: key,
      };
    }
    if (
      !data.chats[data.index] ||
      !data.chats.every((x) => Array.isArray(x.messages))
    )
      throw Error("Proje geçmişi bozuk");
    this.active = c;
    this.key = key;
    this.models = data.models;
    this.efforts = data.efforts || {};
    c.state.efforts = this.efforts[key] || {};
    // Keep a foreign thread identifier out of the active client, but preserve
    // it on disk until a new account actually sends a message.
    this.previous = data.chats;
    c.history = this;
    c.chats = data.chats.map((item) => ({
      ...item,
      thread: item.owner === key ? item.thread : null,
    }));
    c.restore = new Set(c.chats.map((x) => x.thread).filter(Boolean));
    const chat = c.chats[data.index];
    c.thread = chat.thread;
    const model = this.models[key];
    Object.assign(c.state, {
      index: data.index,
      messages: chat.messages,
      titles: c.chats.map(
        (x, i) => x.messages[0]?.text.slice(0, 35) || "Sohbet " + (i + 1),
      ),
      writable: false,
      plan: false,
      device: null,
      steps: [],
      question: null,
      model:
        model &&
        (!c.state.models.length || c.state.models.some((m) => m.id === model))
          ? model
          : c.state.model,
    });
    c.device = null;
    this.save(c);
  }
  save(c) {
    if (this.active !== c) return;
    const { index, model, messages } = c.state;
    if (model) this.models[this.key] = model;
    this.efforts[this.key] = c.state.efforts || {};
    const prev = c.chats[index];
    c.chats[index] = {
      owner: prev?.owner || this.key,
      thread: c.thread,
      messages,
    };
    c.state.handoff = this.needsConsent(c);
    const tmp = this.file + ".tmp";
    const chats = c.chats.map((chat, i) =>
      chat.owner === this.key
        ? chat
        : { ...chat, thread: this.previous[i]?.thread || null },
    );
    fs.writeFileSync(
      tmp,
      JSON.stringify({
        chats,
        index,
        models: this.models,
        efforts: this.efforts,
      }),
      { mode: 0o600 },
    );
    fs.renameSync(tmp, this.file);
  }
  needsConsent(c) {
    return (
      !!c.state.messages.length && c.chats[c.state.index]?.owner !== this.key
    );
  }
  authorize(c) {
    if (this.active !== c) throw Error("Proje değişti");
    if (this.needsConsent(c) && !c.confirmContext?.())
      throw Error(
        "Önceki mesajlar paylaşılmadı. Yeni bir sohbet de açabilirsin.",
      );
  }
  claim(c) {
    if (this.active !== c) throw Error("Proje değişti");
    c.chats[c.state.index].owner = this.key;
    c.state.handoff = false;
  }
}
module.exports = { Project, projectId, context };
