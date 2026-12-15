// ConPTY's native worker can stay referenced after the PowerShell process
// exits. Run the Windows integration suite in one runner and end after TAP.
const { spawnSync } = require("node:child_process");
const group = process.argv[2] || "*";
if (!["*", "unit", "integration"].includes(group))
  throw Error("Unknown test group");
const flags =
  process.platform === "win32" && group !== "unit"
    ? ["--test-isolation=none", "--test-force-exit"]
    : [];
const result = spawnSync(
  process.execPath,
  ["--test", ...flags, "tests/" + group + "/*.test.js"],
  { cwd: require("node:path").resolve(__dirname, ".."), stdio: "inherit" },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
