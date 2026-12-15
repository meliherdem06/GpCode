const path = require("node:path");
const { promisify } = require("node:util");
const exec = promisify(require("node:child_process").execFile);
const sessions = new Map();
async function input(device, action, points = [], invoke = exec) {
  if (
    !["tap", "swipe", "home"].includes(action) ||
    !device.on ||
    device.kind !== "ios" ||
    !device.id
  )
    throw Error("iOS cihazı hazır değil.");
  const cli = path.join(
    __dirname,
    "../../node_modules/agent-device/bin/agent-device.mjs",
  );
  const node =
    process.versions.electron && process.resourcesPath && !process.defaultApp
      ? path.join(process.resourcesPath, "runtime/bin/node")
      : process.execPath;
  const session = "gpcode-" + device.id;
  const opts = {
    timeout: 240000,
    maxBuffer: 4 * 1024 * 1024,
    env: {
      ...process.env,
      PATH: path.dirname(node) + ":" + process.env.PATH,
      AGENT_DEVICE_NO_UPDATE_NOTIFIER: "1",
      AGENT_DEVICE_STATE_DIR: path.join(
        require("node:os").homedir(),
        "Library",
        "Application Support",
        "GpCode",
        "device-input",
      ),
    },
  };
  const call = (...args) =>
    invoke(
      node,
      [
        cli,
        ...args,
        "--session",
        session,
        "--platform",
        "ios",
        "--udid",
        device.id,
      ],
      opts,
    );
  const ready = sessions.get(session) || call("open");
  sessions.set(session, ready);
  try {
    await ready;
    await call(action === "tap" ? "press" : action, ...points.map(String));
  } catch (e) {
    sessions.delete(session);
    throw Error(
      "iOS denetimi başlatılamadı. " +
        String(e.stderr || e.stdout || e.message).slice(-450),
    );
  }
}
module.exports = { input, forget: (id) => sessions.delete("gpcode-" + id) };
