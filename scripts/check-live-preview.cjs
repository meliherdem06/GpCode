const { app, BrowserWindow } = require("electron");
const { previewService } = require(
  process.cwd() + "/packages/workbench/preview",
);
const assert = require("node:assert/strict");
app
  .whenReady()
  .then(async () => {
    const win = new BrowserWindow({ show: false, width: 1000, height: 700 });
    const server = require("node:http")
      .createServer((req, res) => {
        res.setHeader("Content-Type", "text/html");
        res.end('<button id="pick">Preview</button>');
      })
      .listen(0, "127.0.0.1");
    await new Promise((ok) => server.once("listening", ok));
    const service = previewService(win, () => "http://localhost:3000");
    const args = {
      url: "http://127.0.0.1:" + server.address().port,
      bounds: { x: 300, y: 110, width: 350, height: 280 },
      id: "test",
    };
    await service("open", args);
    const web = win.contentView.children[0].webContents;
    assert.equal(await web.executeJavaScript("typeof require"), "undefined");
    const result = service("pick", args);
    await web.executeJavaScript("document.querySelector('button').click()");
    assert.equal(await result, "#pick");
    await service("close", args);
    console.log("native preview OK");
    app.exit();
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
