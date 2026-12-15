const test = require("node:test");
const assert = require("node:assert/strict");
const { manifest } = require("../../platforms/windows/store/manifest.cjs");
const { updates } = require("../../platforms/windows/updates");

test("Store manifest requires a real identity and reserves revision zero", () => {
  const env = {
    GPCODE_STORE_NAME: "123.Example",
    GPCODE_STORE_PUBLISHER: 'CN="Example & Co"',
    GPCODE_STORE_DISPLAY: "Example & Co",
  };
  for (const key of Object.keys(env))
    assert.throws(() => manifest({ ...env, [key]: "" }), /missing/i);
  const xml = manifest(env, "1.2.3");
  assert.match(xml, /Publisher="CN=&quot;Example &amp; Co&quot;"/);
  assert.match(xml, /Version="1.2.3.0" ProcessorArchitecture="x64"/);
  assert.match(xml, /<PublisherDisplayName>Example &amp; Co</);
  assert.match(xml, /Language="tr-TR"/);
  assert.match(xml, /runFullTrust/);
  assert.doesNotMatch(xml, /LocalTest/);
  assert.match(manifest({ GPCODE_STORE_TEST: "1" }), /GpCode.LocalTest/);
  assert.throws(() => manifest(env, "1.2.65536"));
});

test("Store updates never load the GitHub updater or offer EXE installs", async () => {
  const messages = [];
  const handler = updates(
    { isDestroyed: () => false, webContents: { send: (_, m) => messages.push(m.msg) } },
    { dialog: { showMessageBox: (_, m) => messages.push(m.message) } },
    undefined,
    true,
  );
  for (const action of ["check", "menu", "install"]) await handler(action);
  assert.equal(messages.length, 3);
  for (const message of messages) assert.match(message, /Microsoft Store/);
});
