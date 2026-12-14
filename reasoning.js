const levels = ["low", "medium", "high", "xhigh", "max"];
function apiEfforts(claude, m, id) {
  if (claude) {
    const advertised = m.capabilities?.effort;
    return advertised?.supported
      ? levels.filter((l) => advertised[l]?.supported)
      : [];
  }
  if (
    /^gemini-3(?:\.\d+)?-flash(?:-|$)/.test(id) &&
    !/image|audio|live/.test(id)
  )
    return ["minimal", "low", "medium", "high"];
  if (/^gemini-3\.1-pro(?:-|$)/.test(id) && !/image/.test(id))
    return ["low", "medium", "high"];
  if (/^gemini-3-pro(?:-|$)/.test(id) && !/image/.test(id))
    return ["low", "high"];
  return [];
}
function current(s) {
  const model = s.models.find((m) => m.id === s.model);
  const allowed = model?.efforts || [];
  return (
    [s.efforts?.[s.model], model?.defaultEffort].find((l) =>
      allowed.includes(l),
    ) || null
  );
}
function select(c, value) {
  const s = c.state;
  if (
    s.busy ||
    !s.model ||
    (value !== null &&
      !s.models.find((m) => m.id === s.model)?.efforts?.includes(value))
  )
    throw Error("Bu modelde seçilen akıl yürütme düzeyi kullanılamıyor.");
  s.efforts = { ...s.efforts, [s.model]: value };
  c.persist();
  c.notify(s);
}
module.exports = { apiEfforts, current, select };
