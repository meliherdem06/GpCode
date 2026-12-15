// T3 is also a minified variable in several bundles. Only change literal
// text, preserving storage keys, protocol identifiers and service URLs.
const { parse } = require("acorn");
function brand(source) {
  if (!/\bT3\b/.test(source)) return source;
  const chunks = [];
  let start = 0;
  parse(source, {
    ecmaVersion: "latest",
    sourceType: "module",
    onToken(token) {
      if (!["string", "template"].includes(token.type.label)) return;
      const raw = source.slice(token.start, token.end);
      if (!/\bT3\b/.test(raw)) return;
      chunks.push(
        source.slice(start, token.start),
        raw
          .replaceAll("T3 Connect", "Remote Connect")
          .replaceAll("T3 Chat", "External Chat")
          .replaceAll("T3 team", "upstream support team")
          .replace(/\bT3\b/g, "GpCode"),
      );
      start = token.end;
    },
  });
  return chunks.join("") + source.slice(start);
}
module.exports = { brand };
