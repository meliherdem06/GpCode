import { i as toModule } from "./rolldown-runtime-9C0vUP4u.js";
import { Rz as loadReact } from "./diffRendering-C4CKImKg.js";
import {
  key,
  read,
  save,
  remember,
  catalog,
  createTurn,
} from "./gp-studio-core.js";
import {
  modes,
  roles,
  writer,
  remaining,
  recommend,
  newJob,
  advance,
  promptFor,
  limitReason,
} from "./gp-team-core.js";
const {
  createElement: h,
  useState,
  useRef,
  useMemo,
  useEffect,
} = toModule(loadReact(), 1);
const box = (className, ...children) => h("div", { className }, ...children);
const btn = (label, onClick, disabled = false, className = "") =>
  h("button", { type: "button", className, onClick, disabled }, label);
const token = (m) => JSON.stringify(m.selection);
const failures = ["failed", "interrupted", "cancelled", "rolled_back"];
const gate = (r) =>
  r?.hasPendingApprovals || r?.hasPendingUserInput || r?.pendingSubagentRequest;
async function git(action, data) {
  const ret = await window.gpWorkspace.teamGit(action, data);
  if (!ret || ret.error) throw Error(ret?.error || "cancelled");
  return ret;
}
function initial(mode = 3) {
  return {
    mode,
    task: "",
    selections: {},
    limits: { calls: mode + 8, budget: 0, price: 0 },
  };
}
export function useTeam(p) {
  const setup = p.setup();
  const env = p.env,
    project = p.project,
    id = key(env, project?.id),
    store = "team:" + id;
  const [job, setJob] = useState(() => {
    const old = read(store);
    return old?.status === "running"
      ? { ...old, status: "paused", reason: "restore" }
      : old;
  });
  const [draft, configure] = useState(() => job || initial());
  const [notice, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const [files, list] = useState(null);
  const [saveError, warn] = useState(false);
  const current = useRef(job),
    working = useRef(false),
    mounted = useRef(true);
  const entries = p.entries || [],
    models = catalog(entries);
  const active = job?.active,
    ref = useMemo(
      () => (active ? { environmentId: env, threadId: active.id } : null),
      [env, active?.id],
    );
  const shell =
    active &&
    setup.threads.find((s) => s.environmentId === env && s.id === active.id);
  const detail = setup.detail(ref)?.projection;
  const run = detail?.runs?.at(-1);
  const status = shell?.latestRun?.status || run?.status;
  const answer = detail?.messages?.findLast(
    (m) =>
      m.role === "assistant" && (!run?.id || !m.runId || m.runId === run.id),
  )?.text;
  const pending = gate(shell);
  const [stale, setStale] = useState(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    setStale(false);
    if (active && (!status || (status === "completed" && !answer))) {
      const timeout = setTimeout(() => setStale(true), 30000);
      return () => clearTimeout(timeout);
    }
  }, [active?.id, status, !!answer]);
  function commit(next) {
    try {
      save(store, next);
    } catch {
      warn(true);
      throw Error("storage");
    }
    current.current = next;
    if (mounted.current) setJob(next);
  }
  function pause(reason) {
    if (current.current?.status === "running")
      commit({ ...current.current, status: "paused", reason });
  }
  async function act(fn) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    notify("");
    try {
      await fn();
    } catch (e) {
      notify(e.message);
      try {
        pause(e.message);
      } catch {
        warn(true);
      }
    } finally {
      working.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function chosen(options, role) {
    const pick = options.selections[role];
    return pick
      ? models.find((m) => token(m) === pick)
      : recommend(models, entries, role, options.mode);
  }
  function available(j, role) {
    const m = chosen(j, role);
    if (!m) return;
    const entry = (x) =>
      entries.find((e) => e.instanceId === x.selection.instanceId);
    const source = entry(m);
    const left = (x) => remaining(entry(x), x.selection.model);
    const usable = (x) =>
      left(x) > 0 &&
      (!j.exhausted?.[x.selection.instanceId] ||
        Date.parse(entry(x).snapshot.usageLimits.checkedAt) >
          j.exhausted[x.selection.instanceId]);
    if (
      usable(m) ||
      (!j.exhausted?.[m.selection.instanceId] &&
        left(m) !== 0 &&
        j.reason !== "quota")
    )
      return m;
    if (j.auto && source?.continuationGroupKey)
      return models.find(
        (x) =>
          x.selection.model === m.selection.model &&
          entry(x)?.continuationGroupKey === source.continuationGroupKey &&
          usable(x),
      );
  }
  useEffect(() => {
    if (
      job?.status !== "paused" ||
      !job.auto ||
      job.reason !== "quota" ||
      busy ||
      saveError
    )
      return;
    const retry = () => {
      if (
        current.current === job &&
        !working.current &&
        available(job, job.queue[0].role)
      )
        act(() => commit({ ...job, status: "running", reason: "" }));
    };
    const timer = setInterval(retry, 15000);
    retry();
    return () => clearInterval(timer);
  }, [job, entries, busy, saveError]);
  async function launch() {
    const j = current.current;
    if (j?.status !== "running" || j.active) return;
    if (j.peer && j.queue[0].slot === j.peer.slot)
      return commit({ ...j, active: j.peer, peer: null });
    let next = { ...j };
    const calls = [];
    for (const step of j.queue.slice(0, j.queue[0].pair && !j.peer ? 2 : 1)) {
      const role = step.role,
        model = available(j, role);
      const reason =
        limitReason(next, j.limits.price) ||
        (!model ? (chosen(j, role) ? "quota" : "model") : "");
      if (reason) {
        if (calls.length) break;
        return pause(reason);
      }
      const stepId = crypto.randomUUID(),
        peer = !!calls.length;
      const { tree } = await git("prepare", {
        id: j.id,
        step: stepId,
        write: writer(step),
        parallel: peer,
      });
      if (!mounted.current || current.current !== j) return;
      if (!tree) throw Error("tree");
      const threadId = setup.newId();
      const input = createTurn({
        id: threadId,
        project: project.id,
        branch: null,
        tree,
        selection: model.selection,
        prompt: remember(id, promptFor({ ...j, queue: [step] })),
        title:
          roles[role][document.documentElement.lang.startsWith("tr") ? 0 : 1] +
          " · " +
          j.task.slice(0, 65),
        plan: !writer(step) && (role !== "tester" || !!step.consult),
        messageId: setup.messageId(),
      });
      const field = peer ? "peer" : "active";
      next[field] = {
        id: threadId,
        step: stepId,
        role,
        tree,
        model: model.name,
        account: model.selection.instanceId,
        slot: step.slot,
      };
      next.requests++;
      next.spent += j.limits.price;
      calls.push({ field, input });
    }
    commit(next);
    const results = await Promise.allSettled(
      calls.map(({ input }) => p.start({ environmentId: env, input })),
    );
    results.forEach((r, i) => {
      if (r.status === "fulfilled" && r.value._tag === "Failure") {
        const error = setup.error(r.value);
        const account = next[calls[i].field].account;
        const quota = !i && /quota|usage.limit|rate.limit/i.test(error);
        commit({
          ...current.current,
          [calls[i].field]: null,
          status: "paused",
          reason: quota ? "quota" : "failed",
          ...(quota
            ? { exhausted: { ...next.exhausted, [account]: Date.now() } }
            : {}),
        });
        notify(error);
      } else if (r.status === "rejected") pause("failed");
    });
  }
  useEffect(() => {
    if (
      !job ||
      job.status !== "running" ||
      busy ||
      saveError ||
      working.current
    )
      return;
    if (!active) {
      act(launch);
      return;
    }
    if (failures.includes(status)) {
      const quota =
        status === "failed" &&
        /quota|usage.limit|rate.limit/i.test(
          JSON.stringify([
            run?.error,
            shell?.latestRun?.error,
            shell?.runtime?.lastError,
          ]),
        );
      act(() =>
        commit({
          ...job,
          status: "paused",
          reason: quota ? "quota" : "failed",
          exhausted: quota
            ? { ...job.exhausted, [active.account]: Date.now() }
            : job.exhausted,
          active: null,
          history: [...job.history, { ...active, kind: status, text: "" }],
        }),
      );
      return;
    }
    if (
      stale &&
      status === "completed" &&
      !answer &&
      !pending &&
      !shell?.runtime?.activeRunId
    ) {
      act(() =>
        commit({
          ...job,
          status: "paused",
          reason: "blocked",
          active: null,
          history: [...job.history, { ...active, kind: "BLOCKED", text: "" }],
        }),
      );
      return;
    }
    if (
      status !== "completed" ||
      pending ||
      !answer ||
      shell?.runtime?.activeRunId ||
      (run && run.status !== "completed")
    )
      return;
    act(async () => {
      try {
        await git("finish", { id: job.id, step: active.step });
      } catch (e) {
        if (e.message !== "overlap") throw e;
        return commit({
          ...job,
          status: "paused",
          reason: "overlap",
          active: null,
          history: [
            ...job.history,
            { ...active, kind: "CONFLICT", text: answer.slice(0, 5000) },
          ],
        });
      }
      const next = advance(current.current, answer);
      commit(next);
      if (
        next.status === "done" &&
        next.repairs &&
        read("memory:" + id)?.learn
      ) {
        const lesson = next.history.findLast(
          (r) => r.role === "developer" && r.kind === "PASS",
        );
        if (lesson)
          save(
            "lessons:" + id,
            [lesson.text.slice(0, 600), ...read("lessons:" + id, [])].slice(
              0,
              5,
            ),
          );
      }
    });
  }, [
    job,
    status,
    answer,
    stale,
    run?.status,
    busy,
    pending,
    shell?.runtime?.activeRunId,
    saveError,
  ]);
  function start() {
    act(async () => {
      const root = project?.workspaceRoot;
      if (!root || !window.gpWorkspace?.teamGit) throw Error("project");
      const created = await git("create", { folder: root });
      if (!mounted.current) return;
      commit(newJob({ ...draft, ...created }));
      list(null);
    });
  }
  function resume() {
    act(() =>
      commit({
        ...job,
        limits: draft.limits,
        selections: draft.selections,
        status: "running",
        reason: "",
      }),
    );
  }
  function stop() {
    act(async () => {
      commit({ ...job, status: "stopped", reason: "" });
      for (const target of [
        job.peer,
        active && !failures.includes(status) && status !== "completed"
          ? active
          : null,
      ].filter(Boolean)) {
        const r = await p.interrupt({
          environmentId: env,
          input: { threadId: target.id },
        });
        if (r._tag === "Failure") {
          commit({ ...job, status: "paused", reason: "stop" });
          notify(setup.error(r));
        }
      }
    });
  }
  function preview() {
    act(async () => {
      const r = await git("preview", { id: job.id });
      if (r.applied) commit({ ...job, applied: true });
      else list(r.files);
    });
  }
  function apply() {
    act(async () => {
      const r = await git("apply", { id: job.id });
      if (r.applied) commit({ ...job, applied: true });
    });
  }
  function reset() {
    act(() => {
      commit(null);
      configure(initial(draft.mode));
      list(null);
    });
  }
  return {
    job,
    draft,
    configure,
    answer,
    notice,
    busy,
    files,
    saveError,
    active,
    status,
    pending,
    stale,
    models,
    entries,
    chosen,
    start,
    resume,
    stop,
    preview,
    apply,
    reset,
    pause: () => act(() => pause("pause")),
    open: (thread) => setup.navigate(env, thread),
  };
}
export function Team({ team, t, close }) {
  const {
    job,
    draft,
    configure,
    notice,
    busy,
    files,
    saveError,
    active,
    status,
    pending,
    stale,
    models,
    entries,
    chosen,
  } = team;
  const set = (fields) => configure((old) => ({ ...old, ...fields }));
  const tr = document.documentElement.lang.startsWith("tr");
  const roleName = (r) => roles[r][tr ? 0 : 1];
  const modesText = {
    2: t("Ekonomik", "Economy"),
    3: t("Dengeli", "Balanced"),
    6: t("Tam ekip", "Full team"),
  };
  const reason = {
    overlap: t(
      "Dosya çakışması. Devam edersen tasarımcı son değişikliklerle yeniden çalışacak.",
      "File overlap. Resume to rerun the designer on the latest changes.",
    ),
    dirty: t(
      "Git çalışma alanında değişiklikler var. Önce kaydet veya sakla.",
      "Commit or stash local changes before starting.",
    ),
    changed: t(
      "Proje değişti. Değişikliklerin üzerine yazılmadı.",
      "Project changed. Nothing was overwritten.",
    ),
    cancelled: t("İptal edildi.", "Cancelled."),
    git: t(
      "Git işlemi tamamlanamadı. İlk commit, Git kurulumu ve klasör izinlerini kontrol et.",
      "Check Git, an initial commit and folder permissions.",
    ),
    tree: t("Çalışma klasörünü kontrol et.", "Check the worktree."),
    project: t("Yerel bir Git projesi aç.", "Open a local Git project."),
    storage: t(
      "Yerel depolama alanını ve proje konumunu kontrol et.",
      "Check storage and project location.",
    ),
    model: t("Kullanılabilir bir model seç.", "Select an available model."),
    quota: t(
      "Hesabın limiti doldu. Modeli değiştir veya yenilenmesini bekle.",
      "No quota. Switch models or wait for reset.",
    ),
    budget: t(
      "Tahmini maliyet sınırına ulaşıldı.",
      "Estimated cost limit reached.",
    ),
    calls: t("İstek sınırına ulaşıldı.", "Request limit reached."),
    restore: t(
      "Kayıtlı görev bulundu. Devam etmeden önce durumu kontrol et.",
      "Restored task. Review before resuming.",
    ),
    pause: t(
      "Sıradaki istek bekletiliyor. Başlamış istek tamamlanabilir.",
      "Next request paused. The current request can finish.",
    ),
    failed: t(
      "Adım başarısız oldu. Sohbeti inceleyip yeniden deneyebilirsin.",
      "Step failed. Review the chat before retrying.",
    ),
    blocked: t(
      "Sonuç doğrulanamadı. Sohbeti ve proje notlarını kontrol et.",
      "Could not verify the result. Check chat and project notes.",
    ),
    question: t(
      "Soru sınırına ulaşıldı veya hedef rol geçersiz.",
      "Question limit or unknown recipient.",
    ),
    stop: t(
      "Durdurma doğrulanamadı. Sohbeti aç.",
      "Could not verify interruption. Open the chat.",
    ),
  };
  const limits = draft.limits;
  const cost = (value) => "$" + value.toFixed(2);
  const input = (label, k, min, max, step) =>
    h(
      "label",
      null,
      label,
      h("input", {
        type: "number",
        value: limits[k],
        min,
        max,
        step,
        onChange: (e) =>
          set({ limits: { ...limits, [k]: Number(e.target.value) } }),
      }),
    );
  const valid =
    Number.isInteger(limits.calls) &&
    limits.calls >= draft.mode &&
    limits.calls <= 50 &&
    limits.price >= 0 &&
    limits.price <= 10000 &&
    limits.budget >= 0 &&
    limits.budget <= 10000 &&
    (!limits.budget || limits.price > 0);
  const roster = modes[draft.mode];
  const editable = !job || job.status === "paused";
  const issue = saveError ? "storage" : notice || job?.reason;
  const open = (thread) => {
    close();
    team.open(thread);
  };
  const done = job?.status === "done";
  const finished = done || job?.status === "stopped";
  const message = {
    running: t("Çalışıyor", "Running"),
    paused: t("Duraklatıldı", "Paused"),
    done: t("Tamamlandı", "Completed"),
    stopped: t("Durduruldu", "Stopped"),
  };
  const stateName = {
    preparing: t("Hazırlanıyor", "Preparing"),
    running: t("Çalışıyor", "Running"),
    starting: t("Başlıyor", "Starting"),
    completed: t("Tamamlandı", "Completed"),
    waiting: t("Bekliyor", "Waiting"),
    queued: t("Sırada", "Queued"),
  };
  const completed = job
    ? roster.filter(
        (role) =>
          !job.queue.some((s) => s.role === role) &&
          job.history.some((r) => r.role === role),
      ).length
    : 0;
  return box(
    "gp-stack gp-team",
    !job &&
      box(
        "gp-modes",
        ...[2, 3, 6].map((n) =>
          h(
            "button",
            {
              type: "button",
              key: n,
              className: n === draft.mode ? "is-on" : "",
              "aria-pressed": draft.mode === n,
              onClick: () =>
                set({ mode: n, limits: { ...limits, calls: n + 8 } }),
              disabled: busy,
            },
            modesText[n],
            h("small", null, n + t(" ajan", " agents")),
          ),
        ),
      ),
    !job &&
      box(
        "gp-stack",
        ...[
          [
            "parallel",
            "Paralel analiz ve tam ekipte eşzamanlı geliştirme",
            "Parallel analysis and full-team implementation",
          ],
          ["debate", "Ajan tartışması ve ortak karar", "Debate and consensus"],
          [
            "auto",
            "Limitte uyumlu hesaba geç veya yenilenince devam et",
            "Switch compatible accounts or resume after quota reset",
          ],
        ].map(([k, a, b]) =>
          h(
            "label",
            { key: k },
            h("input", {
              type: "checkbox",
              checked: !!draft[k],
              onChange: (e) => set({ [k]: e.target.checked }),
            }),
            " ",
            t(a, b),
          ),
        ),
      ),
    job?.peer &&
      !finished &&
      btn(
        t("Paralel sohbet · ", "Parallel chat · ") + roleName(job.peer.role),
        () => open(job.peer.id),
      ),
    !job
      ? h("textarea", {
          value: draft.task,
          rows: 3,
          maxLength: 5000,
          placeholder: t(
            "Ekibin ne geliştirmesini istiyorsun?",
            "What should the team build?",
          ),
          onChange: (e) => set({ task: e.target.value }),
        })
      : box(
          "gp-card",
          h("h3", null, job.task),
          box(
            "gp-row",
            modesText[draft.mode] + " · " + message[job.status],
            completed + "/" + roster.length,
          ),
          h("progress", { value: completed, max: roster.length }),
          h(
            "small",
            null,
            job.requests +
              " / " +
              job.limits.calls +
              t(" istek", " requests") +
              (job.spent ? " · ≈ " + cost(job.spent) : "") +
              " · " +
              job.repairs +
              t(" düzeltme", " repairs"),
          ),
        ),
    issue && h("p", { role: "status" }, reason[issue] || issue),
    job &&
      !finished &&
      box(
        "gp-row",
        job.status === "running"
          ? btn(t("Duraklat", "Pause"), team.pause, busy)
          : btn(
              t("Devam et", "Resume"),
              team.resume,
              busy || !valid || saveError,
              "gp-primary",
            ),
        btn(t("Durdur", "Stop"), team.stop, busy, "gp-danger"),
      ),
    active &&
      !finished &&
      box(
        "gp-card",
        box(
          "gp-row",
          roleName(active.role) + " · " + active.model,
          btn(t("Sohbeti aç", "Open chat"), () => open(active.id)),
        ),
        h(
          "small",
          null,
          pending
            ? t("Onay veya yanıt bekliyor", "Waiting for approval or input")
            : stale
              ? t(
                  "Durum alınamadı. Sohbeti kontrol et.",
                  "Status unavailable. Check chat.",
                )
              : stateName[status] || status || t("Başlatılıyor…", "Starting…"),
        ),
        team.answer && h("pre", null, team.answer.slice(-800)),
        h("small", null, active.tree),
      ),
    ...roster.map((role) => {
      const selected = chosen(draft, role),
        entry = entries.find(
          (e) => e.instanceId === selected?.selection.instanceId,
        );
      const left = remaining(entry, selected?.selection.model);
      const next = job?.queue.some((s) => s.role === role);
      return h(
        "div",
        { key: role, className: "gp-assignment" },
        h("b", null, roleName(role)),
        editable
          ? h(
              "select",
              {
                "aria-label": roleName(role),
                value: draft.selections[role] || "",
                onChange: (e) =>
                  set({
                    selections: { ...draft.selections, [role]: e.target.value },
                  }),
              },
              h(
                "option",
                { value: "" },
                t("Otomatik", "Auto") +
                  " · " +
                  (recommend(models, entries, role, draft.mode)?.name || "—"),
              ),
              ...models.map((m) =>
                h("option", { key: token(m), value: token(m) }, m.name),
              ),
            )
          : h(
              "span",
              null,
              active?.role === role && !finished
                ? t("Aktif", "Active")
                : next
                  ? finished
                    ? "—"
                    : t("Bekliyor", "Queued")
                  : t("Tamamlandı", "Completed"),
            ),
        h(
          "small",
          null,
          editable
            ? left == null
              ? "—"
              : Math.round(left) + "%"
            : job.history.filter((s) => s.role === role).length +
                t(" yanıt", " replies"),
        ),
      );
    }),
    editable &&
      box(
        "gp-stack",
        box(
          "gp-cost",
          input(
            t("En fazla istek", "Max requests"),
            "calls",
            draft.mode,
            50,
            1,
          ),
          input(
            t("Tahmini $/istek", "Estimate $/request"),
            "price",
            0,
            10000,
            0.01,
          ),
          input(
            t("Tahmini bütçe ($)", "Estimated budget ($)"),
            "budget",
            0,
            10000,
            0.01,
          ),
        ),
        h(
          "small",
          null,
          t(
            "0 $ bütçe sınırı kapatır. İstek başına girdiğin tahmin kullanılır. Gerçek sağlayıcı ücreti değişebilir. Otomatik seçim, basit işler için hafif modelleri ve kalan kotayı gözetir.",
            "Zero disables the budget. Estimates use your per-request input. Actual billing may vary. Auto favors lightweight models for simple work and considers remaining quota.",
          ),
        ),
        !valid &&
          h(
            "small",
            null,
            t(
              "İstek sınırı ajan sayısı ile 50 arasında olmalı. Bütçe girersen istek maliyeti de belirt.",
              "Choose between the agent count and 50 requests. A budget requires a cost estimate.",
            ),
          ),
      ),
    !job &&
      h(
        "small",
        null,
        t(
          "Temiz Git projesi gerekir. Ajanlar sırayla ayrı klasörlerde çalışır. En çok iki soru turu ve iki otomatik düzeltme yapılır. Projeyi değiştirirsen geri dönüp devam et.",
          "Requires a clean repository. Agents work sequentially in separate worktrees, with up to two questions and two repair cycles. Return to this project to resume.",
        ),
      ),
    !models.length &&
      h(
        "a",
        { href: "/settings/providers" },
        t("Sağlayıcı bağla", "Connect a provider"),
      ),
    !job &&
      btn(
        t("Ekibi başlat", "Start team"),
        team.start,
        busy ||
          !valid ||
          !draft.task.trim() ||
          roster.some((r) => !chosen(draft, r)),
        "gp-primary",
      ),
    job &&
      job.history.length > 0 &&
      h("h3", null, t("Ekip yazışmaları", "Team handoffs")),
    ...(job?.history || []).map((r) =>
      h(
        "details",
        { key: r.id, className: "gp-card" },
        h("summary", null, roleName(r.role) + " · " + r.kind + " · " + r.model),
        h("pre", null, r.text),
        h("small", null, r.tree),
        btn(t("Sohbeti aç", "Open chat"), () => open(r.id)),
      ),
    ),
    done &&
      !job.applied &&
      btn(
        t("Değişen dosyaları göster", "Review changed files"),
        team.preview,
        busy,
      ),
    done &&
      !job.applied &&
      files &&
      box(
        "gp-card",
        h(
          "pre",
          null,
          files.join("\n") || t("Değişen dosya yok.", "No files changed."),
        ),
        files.length > 0 &&
          btn(
            t("Projeye uygula", "Apply to project"),
            team.apply,
            busy,
            "gp-primary",
          ),
      ),
    job?.applied &&
      h(
        "p",
        null,
        t("Değişiklikler projeye uygulandı.", "Changes applied to project."),
      ),
    finished &&
      btn(
        t("Yeni ekip görevi", "New team task"),
        () => {
          if (
            job.applied ||
            window.confirm(
              t(
                "Görev kaydı kapatılsın mı? Sohbetler ve çalışma klasörleri korunur.",
                "Close this record? Chats and worktrees are retained.",
              ),
            )
          )
            team.reset();
        },
        busy,
      ),
  );
}
