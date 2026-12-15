// Network chunks can split UTF-8 characters, lines or entire SSE events.
async function readReply(body, anthropic, onText) {
  let pending = "",
    data = [],
    answer = "",
    ended = false;
  function line(raw) {
    const value = raw.replace(/\r$/, "");
    if (value.startsWith("data:")) data.push(value.slice(5).trimStart());
    if (value || !data.length) return;
    const payload = data.join("\n");
    data = [];
    if (payload === "[DONE]") {
      ended = true;
      return;
    }
    const event = JSON.parse(payload);
    if (event.error || event.type === "error")
      throw Error("Sağlayıcı yanıtı kesildi.");
    const candidate = event.candidates?.[0];
    if (anthropic ? event.type === "message_stop" : candidate?.finishReason)
      ended = true;
    const text = anthropic
      ? event.type === "content_block_delta" &&
        event.delta?.type === "text_delta"
        ? event.delta.text
        : ""
      : candidate?.content?.parts
          ?.filter((p) => !p.thought)
          .map((p) => p.text || "")
          .join("");
    if (text) {
      answer += text;
      onText(text);
    }
  }
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    const lines = (pending + chunk).split("\n");
    pending = lines.pop();
    for (const l of lines) line(l);
    if (ended) break;
  }
  if (pending) line(pending);
  line("");
  if (!ended) throw Error("Bağlantı kesildi. Yanıt tamamlanamadı.");
  if (!answer) throw Error("Model metin yanıtı döndürmedi.");
  return answer;
}
module.exports = { readReply };
