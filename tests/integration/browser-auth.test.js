const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { patchExternalLinks } = require("../../packages/workbench/client.cjs");
const { openWebLink } = require("../../packages/workbench/external");

test("Claude consent and Cloudflare MCP use the native browser without blank popups", async () => {
  const urls = [];
  const shell = { openExternal: async (url) => urls.push(url) };
  const window = {
    gpWorkspace: { openExternal: (url) => openWebLink(shell, url) },
    open: () => {
      throw Error("unexpected blank tab");
    },
  };
  const api = vm.runInNewContext(
    patchExternalLinks(
      "({openExternal:async e=>{if(window.desktopBridge)return;window.open()}})",
      true,
    ),
    { window },
  );
  const consent = vm.runInNewContext(
    patchExternalLinks(
      "(async (url,accept)=>{let t=!window.desktopBridge?window.open(``,`_blank`):null;if(!await accept())return;t?t.location.href=url:await api.openExternal(url)})",
      false,
    ),
    { window, api },
  );
  const claude =
    "https://claude.ai/oauth/authorize?state=a%2Bb&redirect_uri=http%3A%2F%2Flocalhost";
  const mcp = "https://example.cloudflare.com/authorize?state=c%2Fd";
  await consent(claude, async () => false);
  assert.equal(urls.length, 0);
  await consent(claude, async () => true);
  await api.openExternal(mcp);
  assert.deepEqual(urls, [claude, mcp]);
  await assert.rejects(api.openExternal("file:///C:/"), /Unable to open link/);
});
