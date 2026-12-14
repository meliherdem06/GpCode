function rankAccounts(profiles, sessions, model, now = Date.now()) {
  return profiles
    .map((p) => {
      const s = sessions[p.id];
      const supported = !!(
        s?.connected && s.models.some((m) => m.id === model)
      );
      const limits = s?.limits || [];
      const fresh = !!(
        s?.checked &&
        now - s.checked < 360000 &&
        limits.length &&
        limits.every((l) => !l.reset || l.reset > now)
      );
      const score = fresh ? Math.min(...limits.map((l) => l.remaining)) : null;
      return {
        p,
        s,
        supported,
        score,
        eligible: supported && score > 0 && !s.busy,
      };
    })
    .sort(
      (a, b) =>
        Number(b.eligible) - Number(a.eligible) ||
        Number(b.supported) - Number(a.supported) ||
        (b.score ?? -1) - (a.score ?? -1),
    );
}
if (typeof module !== "undefined") module.exports = { rankAccounts };
