// End-to-end UI exercise against the bundled renderer. Only the provider
// responses and desktop boundary are simulated. These fixtures never ship.
const assert = require("node:assert/strict");
const fixture = `
function useFixture(props){
  const [result,update]=useState(()=>JSON.parse(sessionStorage.getItem("test-turn")||"null"));
  const [batch,setBatch]=useState([]);
  const [used,quota]=useState(10);
  window.setTestUsage=quota;
  const entries=["mini","large"].map((slug,i)=>({instanceId:"test-"+i,enabled:true,status:"ready",isAvailable:true,snapshot:{usageLimits:{checkedAt:new Date().toISOString(),windows:[{usedPercent:used}]}},models:[{slug}]}));
  window.gpWorkspace.teamGit=window.testTeamGit;
  window.finishTest=text=>{
    const next={...result,status:"completed",text};
    sessionStorage.setItem("test-turn",JSON.stringify(next));update(next)
  };
  return {...props,entries,project:{...props.project,workspaceRoot:"demo"},
    start:async({input})=>{
      if(input.message.text.includes("parallel-fixture")){
        const turn={id:input.threadId,input,status:"completed",text:"PASS report-"+input.threadId};
        window.batchTurns=[...(window.batchTurns||[]),turn];
        setBatch(rows=>[...rows,turn]);return {_tag:"Success"}
      }
      const next={id:input.threadId,text:"",input,status:"running"};
      sessionStorage.setItem("test-turn",JSON.stringify(next));
      update(next);return {_tag:"Success"};
    },
    interrupt:async()=>{sessionStorage.setItem("test-stop","yes");return {_tag:"Success"}},
    setup:()=>({threads:batch.length?batch.map(r=>({id:r.id,environmentId:props.env,latestRun:{status:r.status}})):result?[{id:result.id,environmentId:props.env,latestRun:{status:result.status}}]:[],
      detail:ref=>ref&&batch.some(r=>r.id===ref.threadId)?{projection:{runs:[{status:"completed"}],messages:[{role:"assistant",text:"PASS report-"+ref.threadId}]}}:ref&&result&&ref.threadId===result.id?{projection:{runs:[{status:result.status}],messages:[{role:"assistant",text:result.text}]}}:null,
      newId:()=>crypto.randomUUID(),messageId:()=>crypto.randomUUID()})};
}
function TestQuestions(){
  const [index,jump]=useState(0);
  const [answers,answer]=useState({});
  const questions=[1,2,3].map(i=>({id:"q"+i,header:"Question "+i,question:"Sürüm numarası ne olsun?",multiSelect:true,options:[{label:"(Recommended) v1.0.0",description:"Mevcut sürümü koru"}]}));
  return h("div",{id:"fixture-question",style:{position:"fixed",top:70,left:300,width:520,zIndex:1000,background:"var(--background)"}},
    h(window.TestQuestionsPanel,{pendingUserInputs:[{requestId:"demo",responseCapability:"live",questions}],
    threadRef:{environmentId:"local",threadId:"demo"},respondingRequestIds:[],answers,questionIndex:index,gpJump:jump,
    onToggleOption:(id,value)=>{answer({...answers,[id]:{selectedOptionValues:[value],customAnswer:""}});return true},
    onAdvance:()=>{},onDismiss:()=>{}}))
}`;
module.exports = async function checkTeam(page, origin) {
  const fs = require("node:fs/promises"),
    path = require("node:path");
  const temp = await fs.mkdtemp(
    path.join(require("node:os").tmpdir(), "gp-team-browser-"),
  );
  const root = path.join(temp, "demo");
  await fs.mkdir(root);
  const git = (...args) =>
    require("node:child_process").execFileSync("git", args, { cwd: root });
  git("init", "-q", "--template=");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.com",
    "commit",
    "--no-gpg-sign",
    "--allow-empty",
    "-qm",
    "base",
  );
  const request = require("../packages/workbench/team-git").teamGit({
    base: path.join(temp, "data"),
    confirm: async () => true,
  });
  try {
    await page.exposeFunction("testTeamGit", (action, data) =>
      request(action, { ...data, folder: root }),
    );
    await page.route("**/assets/ChatView-*.js", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: (await response.text()) + "\nwindow.TestQuestionsPanel=GE;",
      });
    });
    await page.route("**/assets/gp-studio.js", async (route) => {
      const response = await route.fetch();
      const source = (await response.text())
        .replace(
          "h(Spaces,{p,id,t,all,",
          `h(Spaces,{p:{...p,setup:()=>({detail:ref=>({projection:{messages:[{role:"assistant",text:ref.threadId+" fixture"}]}})})},id,t,all:[{id:"first",title:"First"},{id:"second",title:"Second"}],`,
        )
        .replace("useTeam(props)", "useTeam(useFixture(props))")
        .replace("if(!open)return null;", "if(!open)return h(TestQuestions);");
      await route.fulfill({ response, body: source + "\n" + fixture });
    });
    page.setDefaultTimeout(30000);
    await page.goto(origin + "/");
    const q = page.locator("#fixture-question");
    await q.getByText("Soru 1", { exact: true }).waitFor();
    assert.equal(await q.getByText("Geri", { exact: true }).count(), 0);
    await q.getByText("(Önerilen) v1.0.0", { exact: true }).click();
    await q.locator("select").selectOption("2");
    await q.getByText("Soru 3", { exact: true }).waitFor();
    await q.locator(".gp-question-bar button").first().click();
    await q.getByText("Soru 2", { exact: true }).waitFor();
    await q.locator("select").selectOption("0");
    await q.locator("[aria-pressed=true]").waitFor();
    console.log("Question jump, back, translation and answer retention passed");
    const dialog = page.locator("dialog.gp-studio[open]");
    const open = async () => {
      await page
        .locator(".gp-navigation")
        .getByText("Görev merkezi", { exact: true })
        .click();
      await dialog.getByText("Ajan ekibi", { exact: true }).click();
    };
    await open();
    const nav = dialog.locator("nav");
    await nav.getByText("Yan yana sohbet").click();
    assert.equal(
      await dialog.locator(".gp-tab, .gp-tabs, input[type=color]").count(),
      0,
    );
    assert.equal(await nav.getByText("Sohbet sekmeleri").count(), 0);
    assert.equal(await page.locator("[data-gp-icon]").count(), 0);
    const left = dialog.getByLabel("Sol sohbet");
    const right = dialog.getByLabel("Sağ sohbet seç");
    await left.selectOption("first");
    assert.equal(await right.locator('option[value="first"]').count(), 0);
    await right.selectOption("second");
    await dialog.getByText("first fixture").waitFor();
    await dialog.getByText("second fixture").waitFor();
    await right.selectOption("");
    assert.equal(await dialog.locator(".gp-chat").count(), 1);
    await right.selectOption("second");
    await dialog.getByText("second fixture").waitFor();
    await nav.getByText("Ajan ekibi").click();
    console.log(
      "Independent split chats without tabs or project badges passed",
    );
    const panel = dialog.locator(".gp-team");
    const click = (text) => panel.getByText(text, { exact: true }).click();
    for (const [i, n] of [
      [1, 3],
      [2, 6],
      [0, 2],
    ]) {
      await panel.locator(".gp-modes button").nth(i).click();
      assert.equal(await panel.locator("select").count(), n);
    }
    await panel.locator("textarea").fill("test teamwork");
    await click("Ekibi başlat");
    const read = () =>
      page.evaluate(() => JSON.parse(sessionStorage.getItem("test-turn")));
    const finish = (text) =>
      page.evaluate((text) => window.finishTest(text), text);
    const waitNext = (id) =>
      page.waitForFunction((id) => {
        const r = JSON.parse(sessionStorage.getItem("test-turn"));
        return r && r.id !== id;
      }, id);
    await waitNext(null);
    const first = await read();
    const file = (turn) =>
      path.join(turn.input.bootstrap.createThread.worktreePath, "demo.js");
    assert.ok(file(first).startsWith((await fs.realpath(temp)) + path.sep));
    await fs.writeFile(file(first), "broken");
    await click("Duraklat");
    await finish("PASS developer-result");
    await page.reload();
    await open();
    await click("Devam et");
    await waitNext(first.id);
    const second = await read();
    assert.match(second.input.message.text, /developer-result/);
    assert.equal(await fs.readFile(file(second), "utf8"), "broken");
    await finish("FAIL broken function");
    await waitNext(second.id);
    const third = await read();
    assert.match(third.input.message.text, /broken function/);
    await fs.writeFile(file(third), "fixed");
    await finish("PASS fixed");
    await waitNext(third.id);
    assert.equal(await fs.readFile(file(await read()), "utf8"), "fixed");
    await finish("PASS tests verified");
    await click("Değişen dosyaları göster");
    await panel.getByText("demo.js").waitFor();
    await assert.rejects(fs.stat(path.join(root, "demo.js")), {
      code: "ENOENT",
    });
    await click("Projeye uygula");
    await panel.getByText("Değişiklikler projeye uygulandı.").waitFor();
    assert.equal(
      await fs.readFile(path.join(root, "demo.js"), "utf8"),
      "fixed",
    );
    git("add", "demo.js");
    git(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "commit",
      "--no-gpg-sign",
      "-qm",
      "accepted",
    );
    await click("Yeni ekip görevi");
    await panel.locator("textarea").fill("stop");
    await click("Ekibi başlat");
    await panel.getByText("Sohbeti aç").first().waitFor();
    await click("Durdur");
    await page.waitForFunction(
      () => sessionStorage.getItem("test-stop") === "yes",
    );
    page.once("dialog", (d) => d.accept());
    await click("Yeni ekip görevi");
    await panel.getByText("Tam ekip", { exact: false }).first().click();
    await panel
      .getByText("Paralel analiz", { exact: false })
      .locator("input")
      .check();
    await panel
      .getByText("Ajan tartışması", { exact: false })
      .locator("input")
      .check();
    await panel
      .getByText("Limitte uyumlu", { exact: false })
      .locator("input")
      .check();
    await page.evaluate(() => window.setTestUsage(100));
    await panel.locator("textarea").fill("parallel-fixture");
    await click("Ekibi başlat");
    await panel.getByText("Hesabın limiti doldu.", { exact: false }).waitFor();
    assert.equal(await page.evaluate(() => window.batchTurns?.length || 0), 0);
    await page.evaluate(() => window.setTestUsage(5));
    await page.waitForFunction(() => window.batchTurns?.length === 10);
    await panel.getByText("Değişen dosyaları göster").waitFor();
    const turns = await page.evaluate(() => window.batchTurns);
    for (const i of [0, 6]) {
      const a = turns[i],
        b = turns[i + 1],
        next = turns[i + 2];
      assert.notEqual(file(a), file(b));
      assert.ok(!b.input.message.text.includes("report-" + a.id));
      assert.ok(next.input.message.text.includes("report-" + a.id));
      assert.ok(next.input.message.text.includes("report-" + b.id));
    }
    console.log(
      "Concurrent analysis, consensus and parallel implementation passed",
    );
    console.log(
      "Team modes, pause, restart, Git handoff, repair, retest, apply and interrupt passed",
    );
  } finally {
    await fs.rm(temp, { force: true, recursive: true, maxRetries: 5 });
  }
};
