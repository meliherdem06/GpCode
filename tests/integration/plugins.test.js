const { test } = require("node:test");
const assert = require("node:assert/strict");
const { pluginStore, normalize } = require("../../packages/workbench/plugins");

const id = "example@openai-api-curated";
const cx = { pluginId: id, installPolicy: "AVAILABLE" };
const cc = "example@claude-plugins-official";

test("plugin panel accepts only provider-reported marketplace ids and available policies", () => {
  const data = {
    installed: [],
    available: [
      cx,
      { ...cx, pluginId: "--flag@openai-curated" },
      {
        ...cx,
        pluginId: "other@openai-curated",
        installPolicy: "NOT_AVAILABLE",
      },
      { ...cx, pluginId: "untrusted@external" },
      { ...cx, pluginId: "../bad@openai-curated" },
    ],
  };
  assert.deepEqual(
    normalize("codex", data, false).map((i) => i.id),
    [id],
  );
  assert.deepEqual(
    normalize(
      "claude",
      { available: [{ pluginId: cc }], installed: [] },
      false,
    ),
    [],
  );
});

test("Codex add and remove re-read actual profile state before reporting success", async () => {
  let installed = false;
  const calls = [];
  const request = pluginStore({
    confirm: async () => true,
    run: async (provider, args) => {
      assert.equal(provider, "codex");
      if (args[0] === "list")
        return { available: [cx], installed: installed ? [cx] : [] };
      calls.push(args);
      installed = args[0] === "add";
    },
  });
  assert.equal(
    (await request("codex", "install", "forged@openai-curated")).error,
    "invalid",
  );
  assert.equal(
    (await request("codex", "install", id)).items[0].installed,
    true,
  );
  assert.equal((await request("codex", "install", id)).error, "invalid");
  assert.equal(
    (await request("codex", "remove", id)).items[0].installed,
    false,
  );
  assert.deepEqual(calls, [
    ["add", id],
    ["remove", id],
  ]);
});

test("no installation without confirmation and no false success when CLI state is unchanged", async () => {
  let ok = false,
    changes = 0;
  const request = pluginStore({
    confirm: async () => ok,
    run: async (_, args) => {
      if (args[0] === "list") return { installed: [], available: [cx] };
      changes++;
    },
  });
  assert.equal((await request("codex", "install", id)).cancelled, true);
  assert.equal(changes, 0);
  ok = true;
  assert.equal((await request("codex", "install", id)).error, "verify");
  assert.equal(changes, 1);
});

test("Claude validates the official source and limits changes to user scope", async () => {
  let source = "other/repo",
    installed = false;
  const calls = [];
  const request = pluginStore({
    confirm: async () => true,
    run: async (_, args) => {
      if (args[0] === "marketplace")
        return [
          { name: "claude-plugins-official", source: "github", repo: source },
        ];
      if (args[0] === "list")
        return {
          installed: installed ? [{ id: cc, scope: "user" }] : [],
          available: installed ? [] : [{ pluginId: cc }],
        };
      calls.push(args);
      installed = args[0] === "install";
    },
  });
  assert.equal((await request("claude", "install", cc)).error, "source");
  source = "anthropics/claude-plugins-official";
  assert.equal((await request("claude", "install", cc)).changed, true);
  assert.equal((await request("claude", "remove", cc)).changed, true);
  assert.deepEqual(calls, [
    ["install", cc, "--scope", "user"],
    ["uninstall", cc, "--scope", "user", "--keep-data"],
  ]);
});

test("Claude only registers the fixed official repository after approval", async () => {
  let connected = false;
  const request = pluginStore({
    confirm: async () => true,
    run: async (_, args) => {
      if (args[0] === "list") return { installed: [], available: [] };
      if (args[1] === "list")
        return connected
          ? [
              {
                name: "claude-plugins-official",
                source: "github",
                repo: "anthropics/claude-plugins-official",
              },
            ]
          : [];
      assert.deepEqual(args, [
        "marketplace",
        "add",
        "anthropics/claude-plugins-official",
      ]);
      connected = true;
    },
  });
  assert.equal((await request("claude", "connect", "fake")).registered, true);
});

test("Codex filters app-only, missing and unresolved external plugins", t=>{
  const fs=require("node:fs"),path=require("node:path");
  const folder=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"gpplugins-"));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const source={source:"local",path:folder};
  const list=()=>normalize("codex",{installed:[],available:[{...cx,source},{...cx,pluginId:"git@openai-curated",source:{source:"git"}}]},false);
  assert.equal(list().length,0);
  fs.mkdirSync(path.join(folder,".codex-plugin"));
  const manifest=path.join(folder,".codex-plugin/plugin.json");
  fs.writeFileSync(manifest,JSON.stringify({name:"example",apps:"./.app.json"}));
  assert.equal(list().length,0);
  fs.writeFileSync(manifest,JSON.stringify({name:"example",skills:"./skills"}));
  assert.equal(list().length,0);
  fs.mkdirSync(path.join(folder,"skills"));
  assert.deepEqual(list().map(p=>p.id),[id]);
});

test("Canva needs OAuth and real tools. Removal preserves user settings and credentials", async t=>{
  const fs=require("node:fs"),path=require("node:path");
  const {bridge,url}=require("../../packages/workbench/chat-plugins");
  const base=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"gpchat-"));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const home=path.join(base,"shared-codex"),shadow=path.join(base,"accounts/a");
  const folder=path.join(home,"plugins/cache/openai-api-curated/canva/1");
  for(const d of [shadow,path.join(base,"userdata"),path.join(folder,".codex-plugin"),path.join(folder,"skills/design")])fs.mkdirSync(d,{recursive:true});
  const config=path.join(home,"config.toml");
  fs.writeFileSync(config,"# personal settings\n");
  fs.writeFileSync(path.join(shadow,"auth.json"),"private");
  fs.writeFileSync(path.join(base,"userdata/settings.json"),JSON.stringify({providerInstances:{a:{driver:"codex",config:{homePath:home,shadowHomePath:shadow}}}}));
  fs.writeFileSync(path.join(folder,".codex-plugin/plugin.json"),JSON.stringify({name:"canva",skills:"./skills"}));
  fs.writeFileSync(path.join(folder,".mcp.json"),JSON.stringify({mcpServers:{canva:{url}}}));
  fs.writeFileSync(path.join(folder,"skills/design/SKILL.md"),"design");
  let signed=false,tools=0;
  const chat=bridge(base,async (_,args,group)=>{
    if(group==="probe")return tools;
    if(args[0]==="login"){signed=true;return;}
    return [{name:"canva",transport:{url},enabled:true,auth_status:signed?"oauth":"not_logged_in"}];
  });
  const item={name:"canva",market:"openai-api-curated",enabled:true,installed:true,version:"1"};
  await chat([item]);
  assert.equal(item.chat,"login");
  assert.equal(fs.readFileSync(path.join(shadow,"skills/gpcode-canva/design/SKILL.md"),"utf8"),"design");
  assert.ok(fs.readFileSync(path.join(shadow,"config.toml"),"utf8").includes(url));
  await chat([item],true);
  assert.equal(item.chat,"unavailable");
  tools=12;
  await chat([item]);
  assert.equal(item.chat,"ready");
  await chat([]);
  assert.equal(fs.readFileSync(config,"utf8"),"# personal settings\n");
  assert.equal(fs.existsSync(path.join(shadow,"skills/gpcode-canva")),false);
  assert.equal(fs.readFileSync(path.join(shadow,"auth.json"),"utf8"),"private");
});
