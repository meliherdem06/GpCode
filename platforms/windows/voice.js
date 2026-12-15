const { spawn } = require("node:child_process");
const readline = require("node:readline");

function recorder(emit, launch = spawn) {
  let current;
  function cancel() {
    if (!current) return;
    const old = current;
    current = null;
    clearTimeout(old.timer);
    old.child.kill();
  }
  function start(exe, { language, token }) {
    if (
      !["tr-TR", "en-US", "de-DE", "fr-FR", "es-ES", "it-IT"].includes(language)
    )
      throw Error("Dikte dilini seçin");
    cancel();
    const child = launch(
      exe,
      [
        "-NoLogo",
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        require("./speech"),
      ],
      {
        windowsHide: true,
        env: { ...process.env, GPCODE_SPEECH_LANGUAGE: language },
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
    const run = (current = { child, token });
    const send = (event, text = "") => {
      if (run !== current) return;
      if (["error", "final"].includes(event)) cancel();
      emit({ token, event, text });
    };
    run.timer = setTimeout(
      () => send("error", "Dikte zaman aşımına uğradı."),
      120000,
    );
    run.finish = () =>
      run.text
        ? send("final", run.text)
        : send("error", "Konuşma algılanmadı.");
    child.once("error", () => send("error", "Dikte yardımcısı açılamadı."));
    child.once("close", () =>
      send("error", "Dikte sona erdi. Mikrofon izinlerini kontrol edin."),
    );
    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      try {
        const m = JSON.parse(line);
        if (m.event === "partial") run.text = m.text;
        send(m.event, m.text);
      } catch {
        send("error", "Dikte yanıtı okunamadı.");
      }
    });
  }
  return {
    start,
    cancel,
    stop(token) {
      if (current && current.token === token) current.finish();
    },
  };
}
function setup(win) {
  const exe = require("./platform").powershell();
  const mic = recorder((m) => {
    if (!win.isDestroyed()) win.webContents.send("dictation", m);
  });
  win.on("closed", mic.cancel);
  win.webContents.on("render-process-gone", mic.cancel);
  win.webContents.on("did-start-loading", mic.cancel);
  return (data) => {
    if (data.op === "cancel") return mic.cancel();
    if (data.op === "stop") return mic.stop(data.token);
    mic.start(exe, data);
    return "native";
  };
}
module.exports = { recorder, setup };
