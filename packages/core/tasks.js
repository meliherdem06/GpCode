function startParams(c, model, writable = false) {
  return {
    model,
    modelProvider: "openai",
    cwd: c.folder,
    approvalPolicy: "never",
    sandbox: writable ? "workspace-write" : "read-only",
  };
}
function handleWorker(c, method, p) {
  const job = c.state.jobs.find((j) => j.thread === p?.threadId && j.thread);
  if (!job) return false;
  if (method === "turn/started") job.turn = p.turn.id;
  else if (method === "item/agentMessage/delta") job.text += p.delta;
  else if (method === "item/completed" && p.item.type === "agentMessage")
    job.text = p.item.text;
  else if (method === "turn/completed") {
    job.status = p.turn.status;
    c.quota();
  } else return true;
  c.notify(c.state);
  return true;
}
async function parallel(c, prompts) {
  if (
    !Array.isArray(prompts) ||
    !prompts.length ||
    prompts.length > 4 ||
    !prompts.every((s) => typeof s === "string" && s.trim()) ||
    c.state.jobs.some((j) => j.status === "running") ||
    !c.state.connected
  )
    throw Error("Geçersiz görev");
  const model = c.state.model;
  const effort = require("./reasoning").current(c.state);
  c.choose(model);
  const jobs = prompts.map((prompt) => ({
    prompt,
    text: "",
    status: "running",
  }));
  c.update({ jobs });
  await Promise.all(
    jobs.map(async (job) => {
      try {
        const result = await c.rpc("thread/start", {
          ...startParams(c, model),
          ephemeral: true,
        });
        job.thread = result.thread.id;
        if (job.status !== "running") return;
        const turn = await c.rpc("turn/start", {
          threadId: job.thread,
          model,
          effort,
          input: [{ type: "text", text: job.prompt, text_elements: [] }],
          approvalPolicy: "never",
          sandboxPolicy: { type: "readOnly", networkAccess: false },
        });
        job.turn = turn.turn?.id || job.turn;
        if (job.cancel && job.turn)
          await c.rpc("turn/interrupt", {
            threadId: job.thread,
            turnId: job.turn,
          });
      } catch {
        job.status = "failed";
      }
      c.notify(c.state);
    }),
  );
}
async function cancel(c, index) {
  const job = c.state.jobs[index];
  if (!job || job.status !== "running") return;
  job.cancel = true;
  if (!job.thread) job.status = "interrupted";
  if (job.turn)
    await c.rpc("turn/interrupt", { threadId: job.thread, turnId: job.turn });
  c.notify(c.state);
}
function enqueue(c, text) {
  if (!text?.trim() || !c.state.connected || c.state.queue.length >= 25)
    throw Error("Görev eklenemedi");
  c.state.queue.push({
    text,
    model: c.state.model,
    effort: require("./reasoning").current(c.state),
    plan: c.state.plan,
    writable: !!c.state.writable,
  });
  c.notify(c.state);
  if (!c.state.busy && !c.state.paused) drain(c);
}
function drain(c) {
  const s = c.state;
  if (s.busy || s.paused || !s.queue.length || c.dead) return;
  const task = s.queue[0];
  if (
    task.writable !== !!s.writable ||
    task.plan !== s.plan ||
    !s.models.some((m) => m.id === task.model)
  )
    return c.update({ paused: true });
  s.queue.shift();
  c.choose(task.model);
  if (
    task.effort === null ||
    (task.effort &&
      s.models.find((m) => m.id === task.model)?.efforts?.includes(task.effort))
  )
    require("./reasoning").select(c, task.effort);
  c.send(task.text).catch(() => {
    s.queue.unshift(task);
    c.update({ paused: true });
  });
}
async function transfer(from, to, model) {
  if (
    !from.state.messages.length ||
    from === to ||
    to.state.busy ||
    from.state.busy ||
    !to.state.connected ||
    to.state.queue.length ||
    !to.state.models.some((m) => m.id === model)
  )
    throw Error("Hedef uygun değil");
  const messages = from.state.messages
    .filter((m) => m.text && !m.activity)
    .map((m) => ({ text: m.text, user: !!m.user }));
  if (!messages.length) throw Error("Aktarılabilir metin yok");
  const items = messages.map((m) => ({
    type: "message",
    role: m.user ? "user" : "assistant",
    content: [{ type: m.user ? "input_text" : "output_text", text: m.text }],
  }));
  to.update({ busy: true });
  try {
    const { thread } = await to.rpc("thread/start", {
      ...startParams(to, model),
      ephemeral: false,
      dynamicTools: [require("./agent-device").spec],
    });
    await to.rpc("thread/inject_items", { threadId: thread.id, items });
    to.state.busy = false;
    to.switchChat(-1);
    to.thread = thread.id;
    to.state.titles[to.state.index] = messages[0].text.slice(0, 35);
    to.update({ messages, model, writable: false, plan: false, busy: false });
  } finally {
    if (to.state.busy) to.update({ busy: false });
  }
}
module.exports = { parallel, handleWorker, cancel, enqueue, drain, transfer };
