const { randomUUID } = require("node:crypto");
function profile(input, id = randomUUID()) {
  const label = input.label.trim(),
    model = input.model.trim();
  const left = input.left === "" ? null : Number(input.left);
  const reset = input.reset ? new Date(input.reset).toISOString() : null;
  if (
    !label ||
    label.length > 80 ||
    model.length > 60 ||
    (left !== null && (!Number.isSafeInteger(left) || left < 0))
  )
    throw Error("Geçersiz profil");
  return { id, label, model, left, reset };
}
function partition(p) {
  return "persist:gpcode-" + p.id;
}
module.exports = { profile, partition };
