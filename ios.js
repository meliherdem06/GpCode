const path = require("node:path"),
  fs = require("node:fs");
const hub = require("./ios-hub");
async function developerDir(run, exists = fs.existsSync) {
  const selected = await run("/usr/bin/xcode-select", ["-p"]).catch(() => "");
  const candidates = [
    process.env.DEVELOPER_DIR,
    selected.trim(),
    "/Applications/Xcode.app/Contents/Developer",
    "/Applications/Xcode-beta.app/Contents/Developer",
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const dir = raw.endsWith(".app")
      ? path.join(raw, "Contents/Developer")
      : raw;
    if (exists(path.join(dir, "usr/bin/simctl"))) return dir;
  }
  throw Error(
    "Xcode bulunamadı. Xcode’u açıp Settings → Locations bölümünde Command Line Tools için Xcode’u seç.",
  );
}
function simulator(
  run,
  { resolve = developerDir, request = hub.request } = {},
) {
  const starting = new Map(),
    attached = new Set();
  let developer;
  async function dir() {
    return (developer ??= await resolve(run));
  }
  async function sim(args, options = {}) {
    return run("/usr/bin/xcrun", ["simctl", ...args], {
      ...options,
      env: { ...process.env, DEVELOPER_DIR: await dir() },
    });
  }
  async function list() {
    // CoreSimulatorService can still be initializing on the first invocation.
    const args = ["list", "devices", "available", "-j"];
    try {
      return await sim(args, { timeout: 30000 });
    } catch (e) {
      if (
        !e.killed &&
        !/CoreSimulatorService|connection (invalid|interrupted)|timed out/i.test(
          e.stderr || e.message,
        )
      )
        throw e;
      return sim(args, { timeout: 60000 });
    }
  }
  async function start(d) {
    const root = await dir(),
      id = d.id;
    const app = path.join(root, "Applications/Simulator.app");
    const call = (op) => request(op, d, root);
    if (!d.on) await call("boot").catch(() => {}); // bootstatus -b also recovers an interrupted or concurrent boot.
    const open = run("/usr/bin/open", [app, "--args", "-CurrentDeviceUDID", id])
      .catch(() =>
        run("/usr/bin/open", [
          "-b",
          "com.apple.iphonesimulator",
          "--args",
          "-CurrentDeviceUDID",
          id,
        ]),
      )
      .then(
        () => true,
        () => false,
      );
    try {
      await sim(["bootstatus", id, "-b"], { timeout: 180000 });
    } catch (e) {
      const reason = e.killed
        ? "Üç dakika içinde hazır olmadı."
        : (e.stderr || e.message).trim().slice(-360);
      throw Error(
        "iOS Simulator başlatılamadı. " +
          reason +
          " Xcode → Settings → Components altında iOS runtime’ını kontrol et.",
      );
    }
    try {
      await call("attach");
      attached.add(id);
    } catch {
      attached.delete(id);
    }
    d.on = true;
    const visible = await open;
    return {
      warning: visible
        ? ""
        : "Simulator penceresi açılamadı. Cihazı GpCode önizlemesinden kullanabilirsin.",
    };
  }
  async function control(d, op) {
    const id = d.id;
    if (op === "boot") {
      if (!starting.has(id))
        starting.set(
          id,
          start(d).finally(() => starting.delete(id)),
        );
      return starting.get(id);
    }
    if (op === "shutdown") {
      if (starting.has(id)) throw Error("Cihaz başlatılıyor.");
      try {
        await request("shutdown", d, await dir());
      } catch {
        await sim(["shutdown", id], { timeout: 30000 }).catch((e) => {
          if (!/current state:\s*Shutdown/i.test(e.message)) throw e;
        });
      }
      attached.delete(id);
      d.on = false;
      return;
    }
    if (op === "screen") {
      if (attached.has(id)) {
        try {
          return await request("screen", d, await dir());
        } catch {
          attached.delete(id);
        }
      }
      // SpringBoard may report boot completion before the display is ready.
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const data = await sim(["io", id, "screenshot", "--type=png", "-"], {
            encoding: "buffer",
            timeout: 30000,
            maxBuffer: 32 * 1024 * 1024,
          });
          if (data.toString("ascii", 1, 4) !== "PNG")
            throw Error("Simulator görüntüsü henüz hazır değil.");
          return "data:image/png;base64," + data.toString("base64");
        } catch (e) {
          if (attempt === 2 || /Shutdown|Invalid device/i.test(e.message)) {
            const reason = e.killed
              ? "Zaman aşımı"
              : String(e.stderr || "").trim() || e.message;
            throw Error("Simulator görüntüsü alınamadı. " + reason.slice(-300));
          }
          await new Promise((done) => setTimeout(done, 750 * (attempt + 1)));
        }
      }
    }
    if (op === "dark" || op === "light")
      return sim(["ui", id, "appearance", op]);
    throw Error("Geçersiz Simulator işlemi");
  }
  return {
    sim,
    list,
    control,
    refresh() {
      developer = undefined;
    },
  };
}
module.exports = { simulator, developerDir };
