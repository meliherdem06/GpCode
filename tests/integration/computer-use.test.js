const assert = require("node:assert/strict");
const { test } = require("node:test");
const { computerUse } = require("../../packages/workbench/computer-use");

test("MCP can control only the shared window from a fresh screenshot", async (t) => {
  const requests = [];
  const broker = computerUse(null, async (request) => {
    requests.push(request);
    if (request.action === "inspect") return { pid: 42, owner: "42:1" };
    if (request.action === "screenshot")
      return {
        image: "aW1hZ2U=",
        width: 100,
        height: 50,
        geometry: [50, 50, 100, 50],
      };
    return {};
  });
  const { url, headers } = await broker.start();
  t.after(() => broker.stop());
  const authorization = headers[0].value;
  const request = (method, params, requestHeaders = { authorization }) =>
    fetch(url, {
      method: "POST",
      headers: { ...requestHeaders, "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
  const result = async (method, params) =>
    (await (await request(method, params)).json()).result;
  const call = (name, args) => result("tools/call", { name, arguments: args });

  assert.equal((await request("tools/list", {}, {})).status, 401);
  assert.equal(
    (
      await request(
        "tools/list",
        {},
        { authorization, origin: "https://example.com" },
      )
    ).status,
    403,
  );
  assert.equal(
    (await result("initialize", { protocolVersion: "2025-06-18" }))
      .protocolVersion,
    "2025-06-18",
  );
  assert.deepEqual(
    (await result("tools/list")).tools.map(({ name }) => name),
    ["screenshot", "click", "fill"],
  );
  assert.equal((await call("screenshot", {})).isError, true);
  assert.deepEqual(requests, []);

  await broker.share(31, "TextEdit");
  assert.equal(
    (await call("click", { frame: "missing", x: 1, y: 1 })).isError,
    true,
  );
  assert.equal((await call("screenshot", { window: 32 })).isError, true);
  const screenshot = await call("screenshot", {});
  assert.equal(screenshot.content[1].mimeType, "image/png");
  const frame = screenshot.content[0].text.split(",")[0].slice("Frame ".length);
  const fill = await call("fill", { frame, x: 25, y: 10, text: "Example" });
  assert.equal(fill.isError, undefined);
  assert.deepEqual(requests.at(-1), {
    action: "fill",
    window: 31,
    owner: "42:1",
    geometry: [50, 50, 100, 50],
    x: 0.255,
    y: 0.21,
    text: "Example",
  });
  assert.equal((await call("click", { frame, x: 25, y: 10 })).isError, true);
  broker.revoke();
  assert.equal((await call("screenshot", {})).isError, true);
  assert.equal(requests.length, 3);
});

test("revoking access cancels an in-flight capture and drops its result", async (t) => {
  let captured;
  const pending = new Promise((resolve) => {
    captured = resolve;
  });
  const broker = computerUse(null, async ({ action }, signal) => {
    if (action === "inspect") return { pid: 42, owner: "42:1" };
    captured(signal);
    await new Promise((resolve) =>
      signal.addEventListener("abort", resolve, { once: true }),
    );
    return {
      image: "aW1hZ2U=",
      width: 10,
      height: 10,
      geometry: [0, 0, 10, 10],
    };
  });
  const { url, headers } = await broker.start();
  t.after(() => broker.stop());
  await broker.share(31, "TextEdit");
  const response = fetch(url, {
    method: "POST",
    headers: {
      authorization: headers[0].value,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "screenshot" },
    }),
  });
  const signal = await pending;
  broker.revoke();
  assert.equal(signal.aborted, true);
  const { result } = await (await response).json();
  assert.equal(result.isError, true);
  assert.equal(
    result.content.some(({ type }) => type === "image"),
    false,
  );
});

test("macOS never lists windows until Screen Recording and Accessibility are granted", async () => {
  const calls = [];
  let screen = "not-determined",
    trusted = false;
  const access = require("../../packages/workbench/window-access").windowAccess(
    {
      mac: true,
      systemPreferences: {
        getMediaAccessStatus: () => screen,
        isTrustedAccessibilityClient(prompt) {
          if (prompt) calls.push("prompt");
          return trusted;
        },
      },
      desktopCapturer: {
        getSources: async ({ thumbnailSize }) => {
          calls.push(thumbnailSize.width);
          return ["window"];
        },
      },
      requestScreen: () => calls.push("screen"),
      shell: { openExternal: async (url) => calls.push(url.split("?")[1]) },
    },
  );
  assert.equal(await access.sources(), null);
  assert.deepEqual(calls, []);
  access.request("screen");
  screen = "denied";
  access.request("screen");
  await access.open(true);
  access.request("accessibility");
  await access.open(false);
  assert.deepEqual(access.status(), { screen: false, accessibility: false });
  assert.equal(await access.sources(), null);
  screen = "granted";
  assert.equal(await access.sources(), null);
  trusted = true;
  assert.deepEqual(await access.sources(), ["window"]);
  assert.deepEqual(calls, [
    "screen",
    "screen",
    "Privacy_ScreenCapture",
    "prompt",
    "Privacy_Accessibility",
    0,
  ]);
  trusted = false;
  assert.equal(access.allowed(), false);
});

test("macOS insertion requires a fresh frame and bounded text", async (t) => {
  const broker = computerUse("/Helpers/GpComputerUse", async ({ action }) =>
    action === "inspect"
      ? { pid: -1, owner: "owner" }
      : { width: 5, height: 6, image: "abc", geometry: [0, 0, 5, 6] },
  );
  const { url, headers } = await broker.start();
  t.after(() => broker.stop());
  await broker.share(23, "Notes");
  const call = async (name, args) =>
    (
      await (
        await fetch(url, {
          method: "POST",
          headers: {
            authorization: headers[0].value,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            id: 1,
            jsonrpc: "2.0",
            method: "tools/call",
            params: { name, arguments: args },
          }),
        })
      ).json()
    ).result;
  const request = async (text) => ({
    frame: (await call("screenshot", {})).content[0].text
      .split(",")[0]
      .slice(6),
    x: 1,
    y: 1,
    text,
  });
  assert.ok((await call("type", await request("x".repeat(4001)))).isError);
  const args = await request("İstanbul");
  assert.equal((await call("type", args)).isError, undefined);
  assert.ok((await call("type", args)).isError);
});

test("only the permission sheet can prompt and both permissions are rechecked before selection", async () => {
  const { EventEmitter } = require("node:events");
  const {
    createChecklist,
  } = require("../../packages/workbench/permission-checklist");
  let panel,
    handler,
    selected = 0;
  class Sheet extends EventEmitter {
    constructor() {
      super();
      panel = this;
      this.webContents = Object.assign(new EventEmitter(), {
        mainFrame: {},
        setWindowOpenHandler() {},
      });
    }
    async loadFile() {}
    close() {
      this.emit("closed");
    }
  }
  const state = { screen: false, accessibility: false };
  const requests = [];
  createChecklist({
    win: { isDestroyed: () => false },
    BrowserWindow: Sheet,
    ipcMain: {
      handle: (_, fn) => (handler = fn),
      removeHandler: () => (handler = null),
    },
    access: {
      status: () => state,
      allowed: () => state.screen && state.accessibility,
      request: (key) => requests.push(key),
    },
    isTurkish: () => true,
    revoke() {},
    onSelect: () => selected++,
  })();
  const sender = panel.webContents;
  const invoke = (action) =>
    handler({ sender, senderFrame: sender.mainFrame }, action);
  await assert.rejects(handler({ sender, senderFrame: {} }, "screen"));
  assert.deepEqual(requests, []);
  await invoke("screen");
  assert.deepEqual(requests, ["screen"]);
  state.screen = true;
  await invoke("select");
  assert.equal(selected, 0);
  state.accessibility = true;
  assert.equal((await invoke("status")).tr, true);
  await invoke("select");
  assert.equal(selected, 1);
  assert.equal(handler, null);
});

test("main display requires a local grant, invalidates old frames and stops immediately", async t=>{
  const actions=[];
  const broker = computerUse("/Helpers/GpComputerUse", async request=>{
    actions.push(request);
    return {width:80,height:40,image:"abc",geometry:[1,0,0,80,40]};
  });
  const {url,headers} = await broker.start();
  t.after(()=>broker.stop());
  const call = async (name,args={}) => (await (await fetch(url,{
    method:"POST", headers:{"content-type":"application/json",authorization:headers[0].value},
    body:JSON.stringify({id:1,jsonrpc:"2.0",method:"tools/call",params:{name,arguments:args}})
  })).json()).result;
  assert.ok((await call("screenshot")).isError);
  assert.equal(actions.length,0);
  broker.shareDisplay("Ana ekran");
  const frame=(await call("screenshot")).content[0].text.split(",")[0].slice(6);
  assert.equal(actions[0].owner,"main-display");
  assert.equal(actions[0].window,0);
  const args={frame,x:15,y:10};
  assert.ok(!(await call("click",args)).isError);
  assert.ok((await call("click",args)).isError);
  broker.revoke();
  assert.ok((await call("screenshot")).isError);
  assert.equal(actions.length,2);
});

test("screen permission transition relaunches exactly once after a request", async ()=>{
  const {EventEmitter}=require("node:events");
  let panel,handler,restarts=0,screen=false;
  class Panel extends EventEmitter {
    constructor() {
      super(); panel=this;
      this.webContents=Object.assign(new EventEmitter(),{mainFrame:{},setWindowOpenHandler(){}});
    }
    async loadFile(){}
  }
  require("../../packages/workbench/permission-checklist").createChecklist({
    win:{isDestroyed:()=>false}, BrowserWindow: Panel,
    ipcMain:{handle:(_,fn)=>handler=fn,removeHandler(){}},
    access:{status:()=>({screen,accessibility:false}),request(){},allowed:()=>false},
    isTurkish:()=>true, revoke(){}, restart(){restarts++}
  })();
  const sender=panel.webContents;
  const call=action=>handler({sender,senderFrame:sender.mainFrame},action);
  await call("screen");
  assert.equal(restarts,0);
  screen=true;
  await call("status");
  await call("status");
  assert.equal(restarts,1);
  panel.emit("closed");
});

test("screen request tries native prompt before screen-only fallback and settings",async()=>{
  const log=[];
  let granted=false;
  const access=require("../../packages/workbench/window-access").windowAccess({
    mac:true, application:"/Applications/GpCode.app",
    systemPreferences:{getMediaAccessStatus:()=>granted?"granted":"denied",isTrustedAccessibilityClient:()=>false},
    requestScreen:()=>{log.push("request");throw Error("native addon failed");},
    desktopCapturer:{getSources:async options=>{log.push(options);throw Error("denied");}},
    shell:{openExternal:url=>log.push(url.split("?")[1]),showItemInFolder:file=>log.push(file)}
  });
  await access.request("screen");
  access.reveal();
  assert.deepEqual(log,["request",{types:["screen"],thumbnailSize:{width:0,height:0},fetchWindowIcons:false},"Privacy_ScreenCapture","/Applications/GpCode.app"]);
  granted=true;
  await access.request("screen");
  assert.equal(log.length,4);
  assert.equal(access.allowed(),false);
});

async function desktopFixture(t,ui) {
  const actions=[];
  const broker=computerUse("/Helpers/GpComputerUse",async request=>{
    actions.push(request);
    if(request.action==="list_windows") return {windows:[
      {owner:"42:time",window:12,app:"Claude"},
      {owner:"42:time",window:13,app:"Claude"},
    ]};
    return {width:200,height:100,image:"abc",geometry:[10,20,200,100]};
  },ui);
  const {url,headers}=await broker.start();
  t.after(()=>broker.stop());
  const call=async(name,args={})=>(await (await fetch(url,{
    method:"POST",headers:{"content-type":"application/json",authorization:headers[0].value},
    body:JSON.stringify({id:1,jsonrpc:"2.0",method:"tools/call",params:{name,arguments:args}})
  })).json()).result;
  const list=async()=>JSON.parse((await call("list_windows")).content[0].text).windows;
  return {broker,actions,call,list};
}

test("covered apps use opaque targets, one app approval, and frame-bound scroll",async t=>{
  let prompts=0,approvals=0;
  const {broker,call,list,actions}=await desktopFixture(t,{
    request(){prompts++;broker.shareDisplay("Desktop");},
    approve(app){approvals++;return app==="Claude";},
  });
  assert.match((await call("screenshot")).content[0].text,/FULL MAIN DISPLAY/);
  const [first,second]=await list();
  assert.deepEqual(Object.keys(first),["target","app"]);
  assert.ok((await call("view_window",{target:"12"})).isError);
  const shot=await call("view_window",{target:first.target});
  const frame=shot.content[0].text.split(",")[0].slice(6);
  const args={frame,x:120,y:40,direction:"down"};
  assert.ok(!(await call("scroll",args)).isError);
  assert.equal(actions.at(-1).window,12);
  assert.equal(actions.at(-1).background,true);
  assert.equal(actions.at(-1).direction,"down");
  assert.ok((await call("scroll",args)).isError);
  assert.ok(!(await call("focus_window",{target:second.target})).isError);
  assert.equal(actions.at(-1).window,13);
  assert.equal(approvals,1);
  broker.revoke();
  assert.ok((await call("screenshot")).isError);
  assert.equal(prompts,1);
  broker.shareDisplay("Desktop");
  assert.ok((await call("view_window",{target:first.target})).isError);
  await call("view_window",{target:(await list())[0].target});
  assert.equal(approvals,2);
});

test("denied application and revoked pending approval never reach the native helper", async t=>{
  let attempts=0;
  const {broker,list,call,actions}=await desktopFixture(t,{
    approve(){if(++attempts===1)return false;broker.revoke();return true;},
  });
  for(let i=0;i<2;i++){
    broker.shareDisplay("Desktop");
    const {target}=(await list())[0];
    assert.ok((await call("view_window",{target})).isError);
    assert.ok((await call("focus_window",{target})).isError);
  }
  assert.equal(attempts,2);
  assert.deepEqual(actions.map(r=>r.action),["list_windows","list_windows"]);
});
