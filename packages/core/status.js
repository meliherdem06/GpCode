function profileStatus(p, now = Date.now()) {
  if (p.reset && Date.parse(p.reset) <= now) return "Limit bilgisini güncelle";
  const time = p.reset
    ? new Date(p.reset).toLocaleString("tr-TR", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
  return [p.left === null ? "Limit bilinmiyor" : p.left + " hak kaldı", time]
    .filter(Boolean)
    .join(" · ");
}
if (typeof module !== "undefined") module.exports = profileStatus;
