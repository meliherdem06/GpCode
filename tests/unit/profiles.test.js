const test = require("node:test"),
  assert = require("node:assert/strict");
const { profile, partition } = require("../../packages/core/profiles");
const statusFor = require("../../packages/core/status");
const input = { label: " A ", model: "", left: "", reset: "" };
test("same label gets independent storage", () => {
  const a = profile(input);
  assert.notEqual(partition(a), partition(profile(input)));
  assert.equal(
    partition(a),
    partition(profile({ ...input, label: "B" }, a.id)),
  );
});
test("unknown and exhausted quotas differ", () => {
  assert.equal(statusFor(profile(input)), "Limit bilinmiyor");
  assert.equal(statusFor(profile({ ...input, left: "0" })), "0 hak kaldı");
});
test("expiry never promises a refill", () => {
  assert.equal(
    statusFor(profile({ ...input, reset: "2020-01-01" }), Date.UTC(2021, 0)),
    "Limit bilgisini güncelle",
  );
});
test("invalid input rejected", () => {
  for (const field of [
    { label: " " },
    { left: "-1" },
    { left: "1.5" },
    { reset: "invalid" },
  ])
    assert.throws(() => profile({ ...input, ...field }));
});
