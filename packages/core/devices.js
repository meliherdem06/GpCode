const { execFile, spawn } = require("node:child_process");
const { promisify } = require("node:util");
const path = require("node:path"),
  os = require("node:os"),
  fs = require("node:fs");
const sdk =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  (process.platform === "win32"
    ? path.join(process.env.LOCALAPPDATA || os.homedir(), "Android", "Sdk")
    : path.join(os.homedir(), "Library/Android/sdk"));
const tool = (dir, name) => {
  const p = path.join(
    sdk,
    dir,
    process.platform === "win32" ? name + ".exe" : name,
  );
  return fs.existsSync(p) ? p : name;
};
const adb = tool("platform-tools", "adb"),
  emulator = tool("emulator", "emulator");
async function run(file, args, opts = {}) {
  return (
    await promisify(execFile)(file, args, {
      windowsHide: true,
      timeout: 15000,
      maxBuffer: 16 * 1024 * 1024,
      encoding: "utf8",
      ...opts,
    })
  ).stdout;
}
const iosHost = require("./ios").simulator(run);
async function discover(exec = run) {
  iosHost.refresh();
  const devices = [],
    warnings = [];
  if (process.platform === "darwin" || exec !== run)
    try {
      const { devices: groups } = JSON.parse(
        exec === run
          ? await iosHost.list()
          : await exec("xcrun", [
              "simctl",
              "list",
              "devices",
              "available",
              "-j",
            ]),
      );
      for (const [runtime, list] of Object.entries(groups))
        if (runtime.includes("iOS"))
          for (const d of list)
            devices.push({
              kind: "ios",
              id: d.udid,
              label:
                d.name +
                " · " +
                runtime.split("iOS-").pop().replaceAll("-", "."),
              on: d.state === "Booted",
            });
      if (!devices.length)
        warnings.push(
          "Xcode → Settings → Components bölümünden iOS runtime indir ve bir Simulator oluştur.",
        );
    } catch (e) {
      warnings.push(
        e.message.startsWith("Xcode bulunamadı")
          ? e.message
          : e.killed
            ? "Simulator cihaz listesi zaman aşımına uğradı. Xcode’u açıp Yenile’ye bas."
            : "Xcode Simulator listesi okunamadı. " +
              String(e.stderr || e.message)
                .trim()
                .slice(-300),
      );
    }
  const running = new Set();
  try {
    for (const [, id] of (await exec(adb, ["devices"])).matchAll(
      /^([^\s]+)\s+device\b/gm,
    )) {
      if (!/^emulator-\d+$/.test(id)) {
        devices.push({
          kind: "android",
          id,
          label: "Android USB/Wi-Fi · " + id,
          physical: true,
          on: true,
        });
        continue;
      }
      const label = (
        await exec(adb, ["-s", id, "emu", "avd", "name"]).catch(() => id)
      ).split(/\r?\n/)[0];
      running.add(label);
      devices.push({ kind: "android", id, label, on: true });
    }
  } catch {
    warnings.push("adb bulunamadı");
  }
  try {
    for (const label of (await exec(emulator, ["-list-avds"])).split(/\r?\n/))
      if (label && !running.has(label))
        devices.push({ kind: "android", id: label, label, on: false });
  } catch {
    warnings.push("Android Emulator bulunamadı");
  }
  return { devices, warnings };
}
async function control(d, op, data) {
  if (!d) throw Error("Cihazı yeniden seç");
  const ios = d.kind === "ios",
    id = d.id;
  if (op === "boot") {
    if (ios) return iosHost.control(d, op);
    if (d.on) return;
    const child = spawn(emulator, ["-avd", id], {
      detached: true,
      stdio: "ignore",
    });
    await require("node:events").once(child, "spawn");
    child.unref();
    return;
  }
  if (!d.on) throw Error("Cihaz kapalı");
  const android = (...args) => run(adb, ["-s", id, ...args]);
  if (d.physical && op === "shutdown")
    throw Error("Fiziksel cihaz kapatılamaz");
  if (ios && op === "shutdown") require("./ios-input").forget(id);
  if (ios && ["shutdown", "screen", "dark", "light"].includes(op))
    return iosHost.control(d, op);
  if (op === "shutdown") return android("emu", "kill");
  if (op === "screen") {
    const buf = await run(adb, ["-s", id, "exec-out", "screencap", "-p"], {
      encoding: "buffer",
    });
    if (buf.toString("ascii", 1, 4) !== "PNG") throw Error("Görüntü alınamadı");
    return "data:image/png;base64," + buf.toString("base64");
  }
  if (ios && op === "gesture") {
    const scale = Number(data.scale);
    if (![1, 2, 3].includes(scale)) throw Error("Ölçek geçersiz");
    return require("./agent-device").execute(d, {
      action: data.points.length === 2 ? "tap" : "swipe",
      points: data.points.map((n) => Math.round(n / scale)),
    });
  }
  if (ios && op === "home") return require("./ios-input").input(d, "home");
  if (!ios) {
    if (["home", "back", "recents"].includes(op))
      return android(
        "shell",
        "input",
        "keyevent",
        { home: "3", back: "4", recents: "187" }[op],
      );
    if (
      op === "gesture" &&
      [2, 4].includes(data.points?.length) &&
      data.points.every((n) => Number.isInteger(n) && n >= 0 && n <= 16384)
    )
      return android(
        "shell",
        "input",
        data.points.length === 2 ? "tap" : "swipe",
        ...data.points.map(String),
      );
  }
  throw Error("Geçersiz işlem");
}
module.exports = { discover, control, run };
