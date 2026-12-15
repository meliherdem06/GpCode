const test = require("node:test");
const assert = require("node:assert/strict");
const { quotaAction } = require("../../packages/core/quota");
const { windows } = require("../../packages/core/codex");
const { workspaceAccounts } = require("../../packages/workbench/quota.cjs");
const { brand } = require("../../packages/workbench/branding.cjs");

const now = Date.now();
function account(id, remaining, extra = {}) {
  return {
    id,
    email: id + "@example.org",
    label: id,
    checked: now,
    ready: true,
    windows: [{ id: "primary", remaining }],
    ...extra,
  };
}
const decide = (accounts, memory = new Map(), busy = false) =>
  quotaAction(accounts, "a", "gpt", busy, memory, now);

test("low balance warns once per period without changing accounts", () => {
  const seen = new Map();
  const check = (n) => decide([account("a", n), account("b", 100)], seen);
  assert.equal(check(11), undefined);
  const warning = check(10);
  assert.match(warning.message, /%10/);
  assert.equal(warning.target, undefined);
  assert.equal(check(3), undefined);
  assert.equal(check(88), undefined);
  assert.match(check(1).message, /%1/);
});

test("waits for idle, then chooses the highest minimum across plan limits", () => {
  const seen = new Map();
  const rows = [account("a", 0), account("b", 30), account("c", 90)];
  rows[2].windows.push({ id: "secondary", remaining: 2 });
  assert.equal(decide(rows, seen, true), undefined);
  assert.equal(decide(rows, seen).target, "b");
  assert.equal(decide(rows, seen), undefined);
});

test("no switch with duplicate logins, unknown, stale, reset or unusable quota", () => {
  const rows = [
    account("a", 0),
    account("b", 90, { email: "A@example.org" }),
    account("c", null),
    account("d", 30, { checked: now - 360000 }),
    account("e", 50, { windows: [{ remaining: 50, reset: now }] }),
    account("f", 10, { ready: false }),
    account("g", 0),
  ];
  const seen = new Map();
  assert.match(decide(rows, seen).message, /bulunamadı/);
  assert.equal(decide(rows, seen), undefined);
  assert.equal(decide([...rows, account("h", 5)], seen).target, "h");
  assert.equal(
    decide([account("a", 0, { checked: 0 }), account("b", 10)]),
    undefined,
  );
});

test("Codex plan windows take priority over unrelated limits", () => {
  const limits = windows({
    rateLimitsByLimitId: {
      spark: { primary: { usedPercent: 100 } },
      codex: {
        primary: { usedPercent: 40 },
        individualLimit: { remainingPercent: 0 },
      },
    },
  });
  const rows = [
    account("a", 0, { windows: limits.filter((w) => w.bucket === "codex") }),
    account("b", 20),
  ];
  assert.equal(decide(rows), undefined);
  rows[0].windows.push({ id: "special", remaining: 0, modelIds: ["other"] });
  assert.equal(decide(rows), undefined);
});

test("workbench respects authentication, model, continuation group and picker restrictions", () => {
  function entry(id, usedPercent, overrides) {
    return {
      instanceId: id,
      displayName: id,
      driverKind: "codex",
      enabled: true,
      installed: true,
      isAvailable: true,
      status: "ready",
      continuationGroupKey: "common",
      models: [{ slug: "gpt" }],
      snapshot: {
        auth: { status: "authenticated", email: id + "@example.org" },
        usageLimits: {
          checkedAt: new Date(now).toISOString(),
          windows: [{ usedPercent }],
        },
      },
      ...overrides,
    };
  }
  const rows = workspaceAccounts(
    [
      entry("a", 100),
      entry("b", 0, { driverKind: "other" }),
      entry("c", 0, { models: [] }),
      entry("d", 0, { enabled: false }),
      entry("e", 0, { continuationGroupKey: "private" }),
      entry("f", 0),
      entry("g", 50),
      entry("h", 0, { snapshot: { auth: { status: "unauthenticated" } } }),
    ],
    "gpt",
    "common",
    (id) => (id === "f" ? "blocked" : null),
  );
  assert.equal(decide(rows).target, "g");
});

test("localized labels are branded without renaming JS variables or storage keys", () => {
  assert.equal(
    brand('const T3 = `T3 server`; localStorage.getItem("t3code:settings");'),
    'const T3 = `GpCode server`; localStorage.getItem("t3code:settings");',
  );
});
