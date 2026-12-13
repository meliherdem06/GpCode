const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
class History {
  constructor(home, folder, account) {
    const id = crypto
      .createHash("sha256")
      .update(JSON.stringify([folder || "", account]))
      .digest("hex");
    this.file = path.join(home, "history-" + id + ".json");
  }
  load(client) {
    if (!fs.existsSync(this.file)) return;
    const { chats, index, model } = JSON.parse(
      fs.readFileSync(this.file, "utf8"),
    );
    if (
      !Array.isArray(chats) ||
      !chats[index] ||
      !chats.every((c) => Array.isArray(c.messages))
    )
      throw Error("history");
    client.chats = chats;
    client.thread = chats[index].thread;
    client.restore = new Set(chats.map((c) => c.thread).filter(Boolean));
    Object.assign(client.state, {
      index,
      model,
      messages: chats[index].messages,
      titles: chats.map(
        (c, i) => c.messages[0]?.text.slice(0, 35) || "Sohbet " + (i + 1),
      ),
    });
  }
  save(client) {
    const { index, model, messages } = client.state;
    client.chats[index] = { thread: client.thread, messages };
    const tmp = this.file + ".tmp";
    fs.writeFileSync(
      tmp,
      JSON.stringify({ index, model, chats: client.chats }),
      { mode: 0o600 },
    );
    fs.renameSync(tmp, this.file);
  }
}
module.exports = History;
