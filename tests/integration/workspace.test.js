const test = require("node:test"),
  assert = require("node:assert/strict");
const { terminal, close } = require("../../packages/core/workspace");
const { discover, control } = require("../../packages/core/devices");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
test(
  "PTY accepts input and resizes without crossing accounts",
  { timeout: 20000 },
  async (t) => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "gp-term-"));
    t.after(() => {
      close();
      fs.rmSync(cwd, { recursive: true });
    });
    let log = "";
    await new Promise((resolve, reject) => {
      const send = (id, op, data) =>
        terminal(
          id,
          cwd,
          cwd,
          op,
          { tab: "1", ...data },
          (account, key, text) => {
            assert.equal(account, "one");
            if (text === null)
              return log.includes(
                process.platform === "win32" ? "GP42" : "28 99",
              )
                ? resolve()
                : reject(Error("Shell did not return the expected result"));
            log += text;
            // ConPTY asks the terminal to report the cursor before reading input.
            if (process.platform === "win32" && text.includes("\x1b[6n"))
              send("one", "input", { text: "\x1b[1;1R" });
          },
        );
      send("one", "start");
      send("two", "input", { text: "echo CROSS_ACCOUNT\r" });
      send("one", "resize", { cols: 99, rows: 28 });
      send("one", "input", {
        text:
          process.platform === "win32"
            ? 'Write-Output ("GP"+(40+2)); exit\r'
            : "stty size; exit\r",
      });
    });
    assert.doesNotMatch(log, /CROSS_ACCOUNT/);
  },
);
test("device list merges running AVDs and filters iOS runtimes", async () => {
  const { devices } = await discover(async (cmd, args) => {
    if (cmd === "xcrun")
      return JSON.stringify({
        devices: {
          "runtime.iOS-18-0": [{ name: "Phone", udid: "one", state: "Booted" }],
          watchOS: [],
        },
      });
    if (args[0] === "devices") return "emulator-5554\tdevice\n";
    if (args[0] === "-s") return "Pixel\nOK\n";
    return "Pixel\nOther\n";
  });
  assert.deepEqual(
    devices.map((d) => [d.id, d.on]),
    [
      ["one", true],
      ["emulator-5554", true],
      ["Other", false],
    ],
  );
  await assert.rejects(control(devices[1], "gesture", { points: [0, "5"] }));
});
test("CLI switches only its own selected profile", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-cli-"));
  try {
    const cmd = (...args) =>
      require("node:child_process").execFileSync(
        process.execPath,
        ["apps/cli/cli.js", ...args],
        { env: { ...process.env, GPCODE_DATA: dir }, encoding: "utf8" },
      );
    fs.writeFileSync(
      path.join(dir, "profiles.json"),
      JSON.stringify([
        { id: "a", label: "One" },
        { id: "b", label: "Two" },
      ]),
    );
    cmd("switch", "2");
    const accounts = require("node:util").stripVTControlCharacters(
      cmd("accounts"),
    );
    assert.match(accounts, /^\* 2 Two$/m);
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});
test("project file view cannot follow a path outside the selected directory", async (t) => {
  const { work } = require("../../packages/core/workspace");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-files-"));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  fs.writeFileSync(path.join(dir, "test.txt"), "ok");
  fs.symlinkSync(
    os.tmpdir(),
    path.join(dir, "outside"),
    process.platform === "win32" ? "junction" : "dir",
  );
  const read = (file) =>
    work(null, { folder: dir }, dir, { kind: "file", file });
  assert.deepEqual(await read("test.txt"), { text: "ok" });
  await assert.rejects(read("outside"), /dışında/);
  await assert.rejects(read("../"), /dışında/);
});
