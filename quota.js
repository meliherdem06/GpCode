// Shared by the desktop process and the packaged web client. No credentials
// are copied. A change only updates the selection for the next turn.
function quotaAction(accounts, active, model, busy, memory, now = Date.now()) {
  function balance(account) {
    const age = now - account.checked;
    if (!(age >= -30000 && age < 360000)) return null;
    const relevant = account.windows.filter(
      (w) => !w.modelIds || w.modelIds.includes(model),
    );
    const plan = relevant.some((w) => ["primary", "secondary"].includes(w.id));
    const values = relevant.filter((w) => !(plan && w.id === "individual"));
    if (
      !values.length ||
      values.some(
        (w) =>
          !Number.isFinite(w.remaining) ||
          (w.reset != null && !(w.reset > now)),
      )
    )
      return null;
    return Math.max(0, Math.min(...values.map((w) => w.remaining)));
  }
  const from = accounts.find((a) => a.id === active);
  if (!from || !model) return;
  const remaining = balance(from);
  if (remaining === null) return;
  const key = JSON.stringify([active, from.email, model]);
  // A previously exhausted account may have renewed while it was inactive.
  for (const account of accounts) {
    if (account !== from && balance(account) > 0)
      memory.delete(JSON.stringify([account.id, account.email, model]));
  }
  if (remaining > 10) {
    memory.delete(key);
    return;
  }
  const last = memory.get(key);
  if (remaining > 0) {
    if (last === "low") return;
    memory.set(key, "low");
    return {
      message:
        from.label +
        " hesabında kalan kullanım hakkı %" +
        Math.ceil(remaining) +
        ".",
    };
  }
  if (busy || last === "switch") return;
  let best = 0,
    target;
  for (const account of accounts) {
    if (
      !account.ready ||
      account.id === active ||
      !account.email ||
      !from.email ||
      account.email.toLowerCase() === from.email.toLowerCase()
    )
      continue;
    const score = balance(account);
    if (score > best) {
      best = score;
      target = account;
    }
  }
  if (target) {
    memory.set(key, "switch");
    return {
      target: target.id,
      message:
        from.label +
        " kotası bitti. " +
        target.label +
        " hesabına geçildi. Kalan kullanım hakkı %" +
        Math.ceil(best) +
        ".",
    };
  }
  if (last === "empty") return;
  memory.set(key, "empty");
  return {
    message:
      from.label +
      " kotası bitti. Bu model için uygun başka bir ChatGPT hesabı bulunamadı.",
  };
}

function showQuota(message) {
  const id = "gpcode-quota-notice";
  const previous = document.getElementById(id);
  const box = previous || document.createElement("div");
  if (!previous) {
    box.id = id;
    box.setAttribute("role", "status");
    box.style.cssText =
      "position:fixed;bottom:32px;left:50%;transform:translateX(-50%);z-index:2147483647;max-width:85vw;padding:12px 18px;border:1px solid #556270;border-radius:12px;background:#182332;color:white;box-shadow:0 4px 20px #0004;font:14px/1.5 system-ui;overflow-wrap:anywhere;cursor:pointer";
    box.onclick = () => box.remove();
    document.body.append(box);
  }
  if (previous?.textContent.includes(message)) return;
  box.textContent = previous ? previous.textContent + " " + message : message;
  clearTimeout(box.hide);
  box.hide = setTimeout(() => box.remove(), 12000);
}

if (typeof module !== "undefined") module.exports = { quotaAction, showQuota };
