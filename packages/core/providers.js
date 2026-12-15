const { context } = require("./project");
const providers = {
  claude: { name: "Claude", url: "https://api.anthropic.com/v1/" },
  gemini: {
    name: "Gemini",
    url: "https://generativelanguage.googleapis.com/v1beta/",
  },
};
function adapter(type, key, request = fetch) {
  if (!Object.hasOwn(providers, type)) throw Error("Sağlayıcı geçersiz");
  const { name, url } = providers[type],
    anthropic = type === "claude";
  async function call(endpoint, body, signal, onText) {
    const headers = anthropic
      ? { "x-api-key": key, "anthropic-version": "2023-06-01" }
      : { "x-goog-api-key": key };
    const res = await request(url + endpoint, {
      headers: { ...headers, "content-type": "application/json" },
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
      signal: signal || AbortSignal.timeout(20000),
      redirect: "error",
    });
    if (!res.ok)
      throw Error(
        name +
          " • " +
          res.status +
          " " +
          ([401, 403].includes(res.status)
            ? "API anahtarı veya erişim izni geçersiz."
            : res.status === 429
              ? "Kota veya istek sınırına ulaşıldı."
              : "İstek başarısız."),
      );
    if (
      onText &&
      res.body &&
      res.headers?.get("content-type")?.includes("text/event-stream")
    )
      return require("./stream").readReply(res.body, anthropic, onText);
    return res.json();
  }
  return {
    name,
    async models() {
      const result = [];
      let cursor = "";
      do {
        const page = await call(
          "models?" + (anthropic ? "limit=100" : "pageSize=100") + cursor,
        );
        for (const m of (anthropic ? page.data : page.models) || []) {
          if (
            !anthropic &&
            !m.supportedGenerationMethods?.includes("generateContent")
          )
            continue;
          const id = anthropic ? m.id : m.name.replace(/^models\//, "");
          if (
            !/^[\w.-]+$/.test(id) ||
            (!anthropic && !id.startsWith("gemini-"))
          )
            continue;
          result.push({
            id,
            efforts: require("./reasoning").apiEfforts(anthropic, m, id),
            label: m.display_name || m.displayName || id,
          });
        }
        cursor = anthropic
          ? page.has_more && page.last_id
            ? "&after_id=" + encodeURIComponent(page.last_id)
            : ""
          : page.nextPageToken
            ? "&pageToken=" + encodeURIComponent(page.nextPageToken)
            : "";
      } while (cursor && result.length < 500);
      if (!result.length) throw Error(name + " için sohbet modeli bulunamadı.");
      return result;
    },
    async reply(model, messages, image, signal, effort, onText) {
      const history = context(messages);
      const match = image?.match(
        /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/,
      );
      let text;
      if (anthropic) {
        const input = history.map((m) => ({
          role: m.role,
          content: [{ type: "text", text: m.text }],
        }));
        if (match)
          input.at(-1).content.push({
            type: "image",
            source: { type: "base64", media_type: match[1], data: match[2] },
          });
        const r = await call(
          "messages",
          {
            model,
            max_tokens: 8192,
            ...(onText ? { stream: true } : {}),
            messages: input,
            ...(effort ? { output_config: { effort } } : {}),
          },
          signal,
          onText,
        );
        if (typeof r === "string") return r;
        text = r.content
          ?.filter((x) => x.type === "text")
          .map((x) => x.text)
          .join("\n");
      } else {
        const contents = history.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.text }],
        }));
        if (match)
          contents
            .at(-1)
            .parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
        const r = await call(
          "models/" +
            encodeURIComponent(model) +
            (onText ? ":streamGenerateContent?alt=sse" : ":generateContent"),
          {
            contents,
            ...(effort
              ? {
                  generationConfig: {
                    thinkingConfig: { thinkingLevel: effort.toUpperCase() },
                  },
                }
              : {}),
          },
          signal,
          onText,
        );
        if (typeof r === "string") return r;
        text = r.candidates?.[0]?.content?.parts
          ?.filter((x) => !x.thought)
          .map((x) => x.text)
          .join("\n");
      }
      if (!text) throw Error(name + " metin yanıtı döndürmedi.");
      return text;
    },
  };
}
async function refresh(c) {
  c.update({
    connected: true,
    status: c.provider.name,
    loadingModels: true,
    provider: c.provider.name,
  });
  try {
    const models = await c.provider.models();
    if (!c.dead)
      c.update({
        models,
        model: models.find((x) => x.id === c.state.model)?.id || models[0].id,
        providerError: null,
      });
  } catch (e) {
    c.update({ providerError: e.message });
  } finally {
    c.update({ loadingModels: false });
  }
}
async function send(c, text, image) {
  const { model, messages, index } = c.state;
  const controller = (c.controller = new AbortController());
  if (!messages.length) c.state.titles[index] = text.slice(0, 35);
  c.history?.claim?.(c);
  messages.push({ user: true, text, model });
  c.update({ busy: true, providerError: null });
  c.persist();
  try {
    let partial;
    const answer = await c.provider.reply(
      model,
      messages,
      image,
      AbortSignal.any([controller.signal, AbortSignal.timeout(180000)]),
      require("./reasoning").current(c.state),
      (delta) => {
        if (c.dead || controller.signal.aborted) return;
        if (!partial) {
          partial = { text: "", model, provider: c.provider.name };
          messages.push(partial);
        }
        partial.text += delta;
        c.publishText("Yazılıyor…");
      },
    );
    if (controller.signal.aborted) throw Error("Yanıt durduruldu");
    if (!c.dead) {
      if (partial) partial.text = answer;
      else messages.push({ text: answer, model, provider: c.provider.name });
    }
  } catch (e) {
    if (!c.dead)
      messages.push({
        text: controller.signal.aborted ? "Yanıt durduruldu" : e.message,
        error: true,
      });
  } finally {
    c.controller = null;
    if (!c.dead) c.update({ busy: false });
  }
}
module.exports = { adapter, refresh, send, providers };
