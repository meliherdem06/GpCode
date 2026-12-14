// Adapted from T3 Code DeviceHubOperations.ts (see LICENSE-T3-Code).
const { fork } = require("node:child_process"),
  path = require("node:path");
let worker,
  seq = 0;
function createHub(dir) {
  const child = fork(path.join(__dirname, "ios-worker.js"), [], {
    silent: true,
    execArgv: [],
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      DEVELOPER_DIR: dir,
      EXPO_DEVICE_HUB_BASE_PATH: "",
      EXPO_DEVICE_HUB_PLATFORM: "ios",
    },
  });
  child.stdout.resume();
  child.stderr.resume();
  const pending = new Map();
  const close = () => {
    if (worker?.child === child) worker = null;
    for (const finish of pending.values())
      finish({ error: "Simulator bağlantısı kapandı." });
    if (child.connected) child.disconnect();
  };
  child.once("error", close);
  child.once("exit", close);
  child.on("message", (data) => pending.get(data.seq)?.(data));
  function request(op, d) {
    return new Promise((resolve, reject) => {
      const n = ++seq;
      const timer = setTimeout(
        () => {
          close();
          child.kill();
        },
        op === "screen" ? 5000 : op === "shutdown" ? 30000 : 180000,
      );
      function finish({ error, image }) {
        clearTimeout(timer);
        pending.delete(n);
        if (error) reject(Error(error));
        else resolve(image);
      }
      pending.set(n, finish);
      child.send({ seq: n, op, id: d.id, name: d.label }, (e) => {
        if (e) finish({ error: e.message });
      });
    });
  }
  return { dir, child, close, request };
}
function request(op, d, dir) {
  if (worker?.dir !== dir) {
    worker?.close();
    worker = createHub(dir);
  }
  return worker.request(op, d);
}
module.exports = { request, close: () => worker?.close() };
